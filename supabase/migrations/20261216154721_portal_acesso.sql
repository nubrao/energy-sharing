-- Portal de rateio: regras de acesso (RLS).
--
-- Tudo é decidido por grupo. Papéis:
--   leitor  vê o grupo e tudo dentro dele
--   editor  + cria/edita ciclos, faturas, resultados e transferências
--   dono    + edita o grupo, as unidades, os ajustes de saldo e os membros; apaga o grupo
-- Visitantes sem login (anon) não acessam nada.

-- ─── quem é membro, e com que papel ──────────────────────────────────────────
-- security definer: lê grupo_membros sem passar pelas regras dela (evita recursão).
create function private.e_membro(p_grupo uuid, p_papel_minimo public.papel_membro default 'leitor')
returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.grupo_membros m
		where m.grupo_id = p_grupo
			and m.user_id = (select auth.uid())
			and case m.papel when 'dono' then 3 when 'editor' then 2 else 1 end
				>= case p_papel_minimo when 'dono' then 3 when 'editor' then 2 else 1 end
	)
$$;

grant usage on schema private to authenticated;
-- no Supabase, funções novas podem nascer liberadas para anon/authenticated: fecha tudo
-- e libera só o que as regras de acesso precisam
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.e_membro(uuid, public.papel_membro) to authenticated;

-- ─── privilégios: só usuários com login ──────────────────────────────────────
revoke all on public.grupos, public.grupo_membros, public.unidades, public.ciclos,
	public.faturas, public.resultados, public.transferencias, public.ajustes_saldo
	from anon;
grant select, insert, update, delete on public.grupos, public.grupo_membros, public.unidades,
	public.ciclos, public.faturas, public.resultados, public.transferencias, public.ajustes_saldo
	to authenticated;

revoke all on function public.saldo_inicial_kwh(uuid) from public, anon;
grant execute on function public.saldo_inicial_kwh(uuid) to authenticated;

alter table public.grupos enable row level security;
alter table public.grupo_membros enable row level security;
alter table public.unidades enable row level security;
alter table public.ciclos enable row level security;
alter table public.faturas enable row level security;
alter table public.resultados enable row level security;
alter table public.transferencias enable row level security;
alter table public.ajustes_saldo enable row level security;

-- ─── grupos ──────────────────────────────────────────────────────────────────
create policy "membros veem o grupo" on public.grupos
	for select to authenticated
	using (criado_por = (select auth.uid()) or private.e_membro(id));
create policy "qualquer conta cria grupo em seu nome" on public.grupos
	for insert to authenticated with check (criado_por = (select auth.uid()));
create policy "dono edita o grupo" on public.grupos
	for update to authenticated using (private.e_membro(id, 'dono')) with check (private.e_membro(id, 'dono'));
create policy "dono apaga o grupo" on public.grupos
	for delete to authenticated using (private.e_membro(id, 'dono'));

-- ─── grupo_membros ───────────────────────────────────────────────────────────
create policy "membros veem os colegas" on public.grupo_membros
	for select to authenticated using (private.e_membro(grupo_id));
create policy "dono adiciona membros" on public.grupo_membros
	for insert to authenticated with check (private.e_membro(grupo_id, 'dono'));
create policy "dono muda papéis" on public.grupo_membros
	for update to authenticated
	using (private.e_membro(grupo_id, 'dono')) with check (private.e_membro(grupo_id, 'dono'));
create policy "dono remove membros e cada um pode sair" on public.grupo_membros
	for delete to authenticated
	using (user_id = (select auth.uid()) or private.e_membro(grupo_id, 'dono'));

-- ─── unidades e ajustes de saldo: dono ───────────────────────────────────────
create policy "membros veem as unidades" on public.unidades
	for select to authenticated using (private.e_membro(grupo_id));
create policy "dono cria unidades" on public.unidades
	for insert to authenticated with check (private.e_membro(grupo_id, 'dono'));
create policy "dono edita unidades" on public.unidades
	for update to authenticated
	using (private.e_membro(grupo_id, 'dono')) with check (private.e_membro(grupo_id, 'dono'));
create policy "dono apaga unidades" on public.unidades
	for delete to authenticated using (private.e_membro(grupo_id, 'dono'));

create policy "membros veem os ajustes" on public.ajustes_saldo
	for select to authenticated using (private.e_membro(grupo_id));
create policy "dono cria ajustes" on public.ajustes_saldo
	for insert to authenticated
	with check (private.e_membro(grupo_id, 'dono') and criado_por = (select auth.uid()));
create policy "dono edita ajustes" on public.ajustes_saldo
	for update to authenticated
	using (private.e_membro(grupo_id, 'dono')) with check (private.e_membro(grupo_id, 'dono'));
create policy "dono apaga ajustes" on public.ajustes_saldo
	for delete to authenticated using (private.e_membro(grupo_id, 'dono'));

-- ─── ciclos, faturas, resultados, transferências: editor ─────────────────────
create policy "membros veem os ciclos" on public.ciclos
	for select to authenticated using (private.e_membro(grupo_id));
create policy "editor cria ciclos" on public.ciclos
	for insert to authenticated with check (private.e_membro(grupo_id, 'editor'));
create policy "editor edita ciclos" on public.ciclos
	for update to authenticated
	using (private.e_membro(grupo_id, 'editor')) with check (private.e_membro(grupo_id, 'editor'));
create policy "editor apaga ciclos" on public.ciclos
	for delete to authenticated using (private.e_membro(grupo_id, 'editor'));

create policy "membros veem as faturas" on public.faturas
	for select to authenticated using (private.e_membro(grupo_id));
create policy "editor cria faturas" on public.faturas
	for insert to authenticated with check (private.e_membro(grupo_id, 'editor'));
create policy "editor edita faturas" on public.faturas
	for update to authenticated
	using (private.e_membro(grupo_id, 'editor')) with check (private.e_membro(grupo_id, 'editor'));
create policy "editor apaga faturas" on public.faturas
	for delete to authenticated using (private.e_membro(grupo_id, 'editor'));

create policy "membros veem os resultados" on public.resultados
	for select to authenticated using (private.e_membro(grupo_id));
create policy "editor grava resultados" on public.resultados
	for insert to authenticated with check (private.e_membro(grupo_id, 'editor'));
create policy "editor regrava resultados" on public.resultados
	for update to authenticated
	using (private.e_membro(grupo_id, 'editor')) with check (private.e_membro(grupo_id, 'editor'));
create policy "editor apaga resultados" on public.resultados
	for delete to authenticated using (private.e_membro(grupo_id, 'editor'));

create policy "membros veem as transferencias" on public.transferencias
	for select to authenticated using (private.e_membro(grupo_id));
create policy "editor grava transferencias" on public.transferencias
	for insert to authenticated with check (private.e_membro(grupo_id, 'editor'));
create policy "editor regrava transferencias" on public.transferencias
	for update to authenticated
	using (private.e_membro(grupo_id, 'editor')) with check (private.e_membro(grupo_id, 'editor'));
create policy "editor apaga transferencias" on public.transferencias
	for delete to authenticated using (private.e_membro(grupo_id, 'editor'));
