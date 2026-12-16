-- Portal de rateio: regras de negócio no banco.
--   • quem cria um grupo vira dono dele
--   • o grupo nunca fica sem dono
--   • ciclo fechado é imutável (e o que está ligado a ele também)
--   • ciclos fecham em ordem, e só o mais recente pode ser reaberto
--   • saldo_inicial_kwh: saldo anterior de cada unidade num ciclo

create schema if not exists private;
revoke all on schema private from public;

-- ─── updated_at ──────────────────────────────────────────────────────────────
create function private.tocar_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
	new.updated_at := now();
	return new;
end $$;

create trigger grupos_updated_at before update on public.grupos
	for each row execute function private.tocar_updated_at();
create trigger unidades_updated_at before update on public.unidades
	for each row execute function private.tocar_updated_at();
create trigger ciclos_updated_at before update on public.ciclos
	for each row execute function private.tocar_updated_at();
create trigger faturas_updated_at before update on public.faturas
	for each row execute function private.tocar_updated_at();

-- ─── quem cria o grupo vira dono ─────────────────────────────────────────────
create function private.grupo_criador_vira_dono() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	if new.criado_por is not null then
		insert into public.grupo_membros (grupo_id, user_id, papel)
		values (new.id, new.criado_por, 'dono')
		on conflict (grupo_id, user_id) do update set papel = 'dono';
	end if;
	return new;
end $$;

create trigger grupos_criador_vira_dono after insert on public.grupos
	for each row execute function private.grupo_criador_vira_dono();

-- O criador também enxerga o grupo por criado_por (necessário para
-- "insert ... returning"). Se ele sair do grupo, criado_por é limpo.
create function private.criador_saiu() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	update public.grupos set criado_por = null
	where id = old.grupo_id and criado_por = old.user_id;
	return old;
end $$;

create trigger grupo_membros_criador_saiu after delete on public.grupo_membros
	for each row execute function private.criador_saiu();

-- ─── o grupo nunca fica sem dono ─────────────────────────────────────────────
-- (exceto quando o próprio grupo está sendo apagado em cascata)
create function private.manter_um_dono() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
	if old.papel = 'dono'
		and (tg_op = 'DELETE' or new.papel <> 'dono')
		and exists (select 1 from public.grupos g where g.id = old.grupo_id)
		and not exists (
			select 1 from public.grupo_membros m
			where m.grupo_id = old.grupo_id and m.papel = 'dono' and m.user_id <> old.user_id
		)
	then
		raise exception 'O grupo precisa de pelo menos um dono. Promova outro membro antes ou apague o grupo.'
			using errcode = 'check_violation';
	end if;
	return coalesce(new, old);
end $$;

create trigger grupo_membros_manter_dono before update or delete on public.grupo_membros
	for each row execute function private.manter_um_dono();

-- ─── ciclos: ordem de fechamento e reabertura ────────────────────────────────
create function private.validar_ciclo() returns trigger
language plpgsql set search_path = '' as $$
begin
	if tg_op = 'UPDATE' and old.status = 'fechado' then
		-- único movimento permitido num ciclo fechado: reabrir
		if new.status = 'rascunho' then
			if exists (
				select 1 from public.ciclos c
				where c.grupo_id = old.grupo_id and c.leitura_anterior >= old.leitura_atual and c.id <> old.id
			) then
				raise exception 'Só o ciclo mais recente pode ser reaberto: há ciclos depois deste.'
					using errcode = 'check_violation';
			end if;
			if (new.leitura_anterior, new.leitura_atual, new.geracao_kwh, new.valor_kwh_credito, new.grupo_id)
				is distinct from (old.leitura_anterior, old.leitura_atual, old.geracao_kwh, old.valor_kwh_credito, old.grupo_id) then
				raise exception 'Reabra o ciclo antes de alterar os dados dele.' using errcode = 'check_violation';
			end if;
			new.fechado_em := null;
			return new;
		end if;
		raise exception 'Ciclo fechado não pode ser alterado. Reabra-o primeiro.' using errcode = 'check_violation';
	end if;

	if new.status = 'fechado' and (tg_op = 'INSERT' or old.status <> 'fechado') then
		if new.calculado_em is null
			or not exists (select 1 from public.resultados r where r.ciclo_id = new.id) then
			raise exception 'Calcule o rateio antes de fechar o ciclo.' using errcode = 'check_violation';
		end if;
		if exists (
			select 1 from public.ciclos c
			where c.grupo_id = new.grupo_id and c.leitura_atual <= new.leitura_anterior
				and c.status <> 'fechado' and c.id <> new.id
		) then
			raise exception 'Feche os ciclos anteriores antes deste.' using errcode = 'check_violation';
		end if;
		new.fechado_em := now();
	end if;
	return new;
end $$;

create trigger ciclos_validar before insert or update on public.ciclos
	for each row execute function private.validar_ciclo();

create function private.bloquear_apagar_ciclo_fechado() returns trigger
language plpgsql set search_path = '' as $$
begin
	-- apagar o grupo inteiro (cascata) continua permitido
	if old.status = 'fechado' and exists (select 1 from public.grupos g where g.id = old.grupo_id) then
		raise exception 'Ciclo fechado não pode ser apagado. Reabra-o primeiro.' using errcode = 'check_violation';
	end if;
	return old;
end $$;

create trigger ciclos_bloquear_apagar before delete on public.ciclos
	for each row execute function private.bloquear_apagar_ciclo_fechado();

-- ─── filhos de ciclo fechado são imutáveis ───────────────────────────────────
create function private.bloquear_se_ciclo_fechado() returns trigger
language plpgsql set search_path = '' as $$
declare
	v_ciclo uuid := coalesce(new.ciclo_id, old.ciclo_id);
	v_grupo uuid := coalesce(new.grupo_id, old.grupo_id);
begin
	-- apagar o grupo inteiro (cascata) continua permitido
	if exists (select 1 from public.ciclos c where c.id = v_ciclo and c.status = 'fechado')
		and exists (select 1 from public.grupos g where g.id = v_grupo) then
		raise exception 'Ciclo fechado: reabra-o para alterar faturas ou resultados.' using errcode = 'check_violation';
	end if;
	return coalesce(new, old);
end $$;

create trigger faturas_ciclo_aberto before insert or update or delete on public.faturas
	for each row execute function private.bloquear_se_ciclo_fechado();
create trigger resultados_ciclo_aberto before insert or update or delete on public.resultados
	for each row execute function private.bloquear_se_ciclo_fechado();
create trigger transferencias_ciclo_aberto before insert or update or delete on public.transferencias
	for each row execute function private.bloquear_se_ciclo_fechado();

-- ─── ajuste de saldo não pode cair num ciclo já fechado ──────────────────────
-- (já entrou, ou deveria ter entrado, no saldo daquele ciclo)
create function private.validar_ajuste() returns trigger
language plpgsql set search_path = '' as $$
declare
	r record;
begin
	for r in select * from (values (old.grupo_id, old.data), (new.grupo_id, new.data)) v(grupo_id, data)
		where v.grupo_id is not null
	loop
		if exists (
			select 1 from public.ciclos c
			where c.grupo_id = r.grupo_id and c.status = 'fechado' and c.leitura_anterior >= r.data
		) and exists (select 1 from public.grupos g where g.id = r.grupo_id) then
			raise exception 'A data % já está num ciclo fechado. Use uma data depois do último ciclo fechado ou reabra-o.', r.data
				using errcode = 'check_violation';
		end if;
	end loop;
	return coalesce(new, old);
end $$;

create trigger ajustes_saldo_validar before insert or update or delete on public.ajustes_saldo
	for each row execute function private.validar_ajuste();

-- ─── saldo anterior de cada unidade num ciclo ────────────────────────────────
-- Um ajuste com data D entra no primeiro ciclo cuja leitura_anterior >= D.
-- saldo anterior = saldo final da unidade no último ciclo FECHADO antes deste
--   + ajustes com data em (leitura_anterior daquele ciclo, leitura_anterior deste].
-- (Os de antes já entraram no saldo daquele ciclo.) Sem ciclo fechado anterior:
-- soma dos ajustes até a leitura_anterior deste ciclo.
-- Roda com as permissões de quem chama (as regras de acesso valem).
create function public.saldo_inicial_kwh(p_ciclo_id uuid)
returns table (unidade_id uuid, saldo_anterior_kwh numeric)
language sql stable security invoker set search_path = '' as $$
	with c as (
		select id, grupo_id, leitura_anterior from public.ciclos where id = p_ciclo_id
	),
	anterior as (
		select p.id, p.leitura_anterior
		from public.ciclos p, c
		where p.grupo_id = c.grupo_id and p.status = 'fechado' and p.leitura_atual <= c.leitura_anterior
		order by p.leitura_atual desc
		limit 1
	)
	select
		u.id,
		coalesce((
			select r.saldo_final_kwh from public.resultados r, anterior a
			where r.ciclo_id = a.id and r.unidade_id = u.id
		), 0)
		+ coalesce((
			select sum(aj.kwh) from public.ajustes_saldo aj
			where aj.unidade_id = u.id
				and aj.data <= c.leitura_anterior
				and aj.data > coalesce((select a.leitura_anterior from anterior a), '-infinity'::date)
		), 0)
	from c
	join public.unidades u on u.grupo_id = c.grupo_id and u.ativa;
$$;
comment on function public.saldo_inicial_kwh(uuid) is
	'Saldo anterior (kWh) de cada unidade ativa no ciclo: saldo final do último ciclo fechado + ajustes.';
