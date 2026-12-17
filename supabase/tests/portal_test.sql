-- Testes das regras do portal (integridade + acesso).
-- Rodar num banco com as migrações aplicadas: psql -v ON_ERROR_STOP=1 -f portal_test.sql
-- Tudo roda dentro de uma transação desfeita no final; não deixa dados.
\set ON_ERROR_STOP 1
begin;

create schema if not exists testes;
grant usage on schema testes to anon, authenticated;

-- "loga" como uma conta (ou como visitante, com null)
create function testes.entrar(p_user uuid) returns void language plpgsql as $$
begin
	perform set_config('role', case when p_user is null then 'anon' else 'authenticated' end, true);
	perform set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
end $$;

-- o comando precisa falhar, com um erro que contenha o trecho
create function testes.falha(p_sql text, p_trecho text) returns void language plpgsql as $$
begin
	begin
		execute p_sql;
	exception when others then
		if position(lower(p_trecho) in lower(sqlerrm)) = 0 then
			raise exception 'FALHOU POR OUTRO MOTIVO: % | esperado: % | sql: %', sqlerrm, p_trecho, p_sql;
		end if;
		return;
	end;
	raise exception 'DEVIA TER FALHADO: %', p_sql;
end $$;

create function testes.igual(p_obtido anyelement, p_esperado anyelement, p_o_que text) returns void
language plpgsql as $$
begin
	if p_obtido is distinct from p_esperado then
		raise exception 'ERRADO (%): obtido %, esperado %', p_o_que, p_obtido, p_esperado;
	end if;
end $$;

grant execute on all functions in schema testes to anon, authenticated;
create table testes.ids (nome text primary key, id uuid not null);
grant all on testes.ids to authenticated;

-- contas fictícias
insert into auth.users (id, email) values
	('00000000-0000-0000-0000-00000000000a', 'a@exemplo.test'),
	('00000000-0000-0000-0000-00000000000b', 'b@exemplo.test'),
	('00000000-0000-0000-0000-00000000000c', 'c@exemplo.test');

-- ─── 1. criar grupo: quem cria vira dono e já enxerga o grupo ────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000a');
with g as (insert into public.grupos (nome, distribuidora) values ('Grupo de teste', 'Distribuidora X') returning id)
insert into testes.ids select 'grupo', id from g;
select testes.igual((select papel::text from public.grupo_membros
	where user_id = auth.uid() and grupo_id = (select id from testes.ids where nome = 'grupo')), 'dono', 'criador vira dono');

-- ─── 2. outra conta não vê nem mexe ──────────────────────────────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000b');
select testes.igual((select count(*) from public.grupos), 0::bigint, 'B não vê grupo alheio');
select testes.falha(format($q$insert into public.unidades (grupo_id, apelido, tipo) values (%L, 'Invasora', 'RECEPTORA')$q$,
	(select id from testes.ids where nome = 'grupo')), 'row-level security');
select testes.falha($q$insert into public.grupos (nome, criado_por) values ('Falso', '00000000-0000-0000-0000-00000000000a')$q$,
	'row-level security');

-- ─── 3. visitante sem login não acessa nada ──────────────────────────────────
select testes.entrar(null);
select testes.falha('select * from public.grupos', 'permission denied');
select testes.falha('select * from public.saldo_inicial_kwh(gen_random_uuid())', 'permission denied');

-- ─── 4. dono monta o grupo ───────────────────────────────────────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000a');
insert into public.grupo_membros (grupo_id, user_id, papel)
select id, '00000000-0000-0000-0000-00000000000b'::uuid, 'leitor'::public.papel_membro from testes.ids where nome = 'grupo'
union all
select id, '00000000-0000-0000-0000-00000000000c'::uuid, 'editor'::public.papel_membro from testes.ids where nome = 'grupo';

with u as (
	insert into public.unidades (grupo_id, apelido, numero_uc, tipo)
	select id, 'Casa 1', '12345678', 'GERADORA'::public.tipo_unidade from testes.ids where nome = 'grupo'
	returning id)
insert into testes.ids select 'u1', id from u;
with u as (
	insert into public.unidades (grupo_id, apelido, numero_uc, tipo)
	select id, 'Casa 2', '87654321', 'RECEPTORA'::public.tipo_unidade from testes.ids where nome = 'grupo'
	returning id)
insert into testes.ids select 'u2', id from u;
select testes.falha(format($q$insert into public.unidades (grupo_id, apelido, tipo) values (%L, 'Casa 3', 'GERADORA')$q$,
	(select id from testes.ids where nome = 'grupo')), 'unidades_uma_geradora_ativa');
select testes.falha(format($q$insert into public.unidades (grupo_id, apelido, tipo, percentual_cota) values (%L, 'Casa 3', 'RECEPTORA', 120)$q$,
	(select id from testes.ids where nome = 'grupo')), 'check constraint');

-- saldo inicial da Casa 1: 100 kWh antes do primeiro ciclo
insert into public.ajustes_saldo (grupo_id, unidade_id, data, kwh, motivo)
select (select id from testes.ids where nome = 'grupo'), (select id from testes.ids where nome = 'u1'),
	'2026-10-15', 100, 'saldo inicial';

-- ─── 5. leitor só vê ─────────────────────────────────────────────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000b');
select testes.igual((select count(*) from public.unidades), 2::bigint, 'leitor vê unidades');
select testes.falha(format($q$insert into public.ciclos (grupo_id, leitura_anterior, leitura_atual) values (%L, '2026-10-15', '2026-11-16')$q$,
	(select id from testes.ids where nome = 'grupo')), 'row-level security');
with x as (update public.unidades set apelido = 'Hackeada' returning 1)
select testes.igual((select count(*) from x), 0::bigint, 'leitor não edita unidade');

-- ─── 6. editor cria ciclos e faturas, mas não unidades ───────────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000c');
select testes.falha(format($q$insert into public.unidades (grupo_id, apelido, tipo) values (%L, 'Casa 3', 'RECEPTORA')$q$,
	(select id from testes.ids where nome = 'grupo')), 'row-level security');
with c as (
	insert into public.ciclos (grupo_id, leitura_anterior, leitura_atual, geracao_kwh, valor_kwh_credito)
	select id, '2026-10-15', '2026-11-16', 1000, 0.8 from testes.ids where nome = 'grupo'
	returning id, dias)
insert into testes.ids select 'c1', id from c;
select testes.igual((select dias from public.ciclos where id = (select id from testes.ids where nome = 'c1')), 32, 'dias do ciclo');
-- ciclo sobreposto
select testes.falha(format($q$insert into public.ciclos (grupo_id, leitura_anterior, leitura_atual) values (%L, '2026-11-01', '2026-12-01')$q$,
	(select id from testes.ids where nome = 'grupo')), 'ciclos_sem_sobreposicao');
-- leitura atual antes da anterior
select testes.falha(format($q$insert into public.ciclos (grupo_id, leitura_anterior, leitura_atual) values (%L, '2027-02-10', '2027-01-10')$q$,
	(select id from testes.ids where nome = 'grupo')), 'check constraint');

insert into public.faturas (grupo_id, ciclo_id, unidade_id, consumo_kwh, injecao_kwh, creditos_compensados_kwh, valor_fatura)
select g.id, c.id, u.id, v.consumo, v.injecao, v.creditos, v.valor
from testes.ids g, testes.ids c,
	(values ('u1', 300, 800, 200, 50.0), ('u2', 450, null, 420, 80.0)) v(un, consumo, injecao, creditos, valor)
	join testes.ids u on u.nome = v.un
where g.nome = 'grupo' and c.nome = 'c1';
select testes.falha(format($q$insert into public.faturas (grupo_id, ciclo_id, unidade_id) values (%L, %L, %L)$q$,
	(select id from testes.ids where nome = 'grupo'), (select id from testes.ids where nome = 'c1'),
	(select id from testes.ids where nome = 'u1')), 'faturas_ciclo_id_unidade_id_key');

-- ─── 7. saldo anterior vem dos ajustes no primeiro ciclo ─────────────────────
select testes.igual((select saldo_anterior_kwh from public.saldo_inicial_kwh((select id from testes.ids where nome = 'c1'))
	where unidade_id = (select id from testes.ids where nome = 'u1')), 100::numeric, 'saldo inicial u1');
select testes.igual((select saldo_anterior_kwh from public.saldo_inicial_kwh((select id from testes.ids where nome = 'c1'))
	where unidade_id = (select id from testes.ids where nome = 'u2')), 0::numeric, 'saldo inicial u2');

-- ─── 8. fechar: só depois de calcular ────────────────────────────────────────
select testes.falha(format($q$update public.ciclos set status = 'fechado' where id = %L$q$,
	(select id from testes.ids where nome = 'c1')), 'Calcule o rateio');

insert into public.resultados (grupo_id, ciclo_id, unidade_id, percentual_cota, cota_kwh, autoconsumo_kwh,
	creditos_compensados_kwh, uso_solar_kwh, saldo_anterior_kwh, saldo_mes_kwh, kwh_comprados, kwh_vendidos,
	saldo_final_kwh, valor_fatura, cosip, multas_juros, transferencia_liquida, custo_final, status)
select g.id, c.id, u.id, 50, 500, v.auto, v.cred, v.uso, v.ant, 500 - v.uso, 0, 0, v.ant + 500 - v.uso,
	v.valor, 0, 0, 0, v.valor, 'NADA'
from testes.ids g, testes.ids c,
	(values ('u1', 200, 200, 400, 100, 50.0), ('u2', 0, 420, 420, 0, 80.0)) v(un, auto, cred, uso, ant, valor)
	join testes.ids u on u.nome = v.un
where g.nome = 'grupo' and c.nome = 'c1';
update public.ciclos set calculado_em = now(), status = 'fechado' where id = (select id from testes.ids where nome = 'c1');
select testes.igual((select fechado_em is not null from public.ciclos where id = (select id from testes.ids where nome = 'c1')),
	true, 'fechado_em preenchido');

-- ciclo fechado é imutável
select testes.falha(format($q$update public.faturas set valor_fatura = 1 where ciclo_id = %L$q$,
	(select id from testes.ids where nome = 'c1')), 'Ciclo fechado');
select testes.falha(format($q$delete from public.resultados where ciclo_id = %L$q$,
	(select id from testes.ids where nome = 'c1')), 'Ciclo fechado');
select testes.falha(format($q$update public.ciclos set geracao_kwh = 1 where id = %L$q$,
	(select id from testes.ids where nome = 'c1')), 'Ciclo fechado');
select testes.falha(format($q$delete from public.ciclos where id = %L$q$,
	(select id from testes.ids where nome = 'c1')), 'Ciclo fechado');

-- ─── 9. o saldo passa para o ciclo seguinte ──────────────────────────────────
with c as (
	insert into public.ciclos (grupo_id, leitura_anterior, leitura_atual, geracao_kwh)
	select id, '2026-11-16', '2026-12-16', 900 from testes.ids where nome = 'grupo'
	returning id)
insert into testes.ids select 'c2', id from c;
select testes.igual((select saldo_anterior_kwh from public.saldo_inicial_kwh((select id from testes.ids where nome = 'c2'))
	where unidade_id = (select id from testes.ids where nome = 'u1')), 200::numeric, 'saldo herdado u1 (100+500-400)');
select testes.igual((select saldo_anterior_kwh from public.saldo_inicial_kwh((select id from testes.ids where nome = 'c2'))
	where unidade_id = (select id from testes.ids where nome = 'u2')), 80::numeric, 'saldo herdado u2 (0+500-420)');

-- ajuste com data dentro do intervalo entra no ciclo seguinte; o antigo (já usado) não conta de novo
select testes.entrar('00000000-0000-0000-0000-00000000000a');
-- não dá para lançar, alterar ou apagar ajuste numa data de ciclo já fechado
select testes.falha(format($q$insert into public.ajustes_saldo (grupo_id, unidade_id, data, kwh, motivo) values (%L, %L, '2026-10-01', 5, 'atrasado')$q$,
	(select id from testes.ids where nome = 'grupo'), (select id from testes.ids where nome = 'u1')), 'ciclo fechado');
select testes.falha('delete from public.ajustes_saldo', 'ciclo fechado');
insert into public.ajustes_saldo (grupo_id, unidade_id, data, kwh, motivo)
select (select id from testes.ids where nome = 'grupo'), (select id from testes.ids where nome = 'u2'),
	'2026-11-16', -30, 'correção';
select testes.igual((select saldo_anterior_kwh from public.saldo_inicial_kwh((select id from testes.ids where nome = 'c2'))
	where unidade_id = (select id from testes.ids where nome = 'u2')), 50::numeric, 'ajuste entra no ciclo seguinte');
select testes.igual((select saldo_anterior_kwh from public.saldo_inicial_kwh((select id from testes.ids where nome = 'c2'))
	where unidade_id = (select id from testes.ids where nome = 'u1')), 200::numeric, 'saldo inicial não conta duas vezes');

-- ─── 10. ordem de fechamento e reabertura ────────────────────────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000c');
with c as (
	insert into public.ciclos (grupo_id, leitura_anterior, leitura_atual)
	select id, '2026-12-16', '2027-01-15' from testes.ids where nome = 'grupo'
	returning id)
insert into testes.ids select 'c3', id from c;
insert into public.resultados (grupo_id, ciclo_id, unidade_id, percentual_cota, cota_kwh, autoconsumo_kwh,
	creditos_compensados_kwh, uso_solar_kwh, saldo_anterior_kwh, saldo_mes_kwh, kwh_comprados, kwh_vendidos,
	saldo_final_kwh, valor_fatura, cosip, multas_juros, transferencia_liquida, custo_final, status)
select g.id, c.id, u.id, 50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 'NADA'
from testes.ids g, testes.ids c, testes.ids u where g.nome = 'grupo' and c.nome = 'c3' and u.nome = 'u1';
update public.ciclos set calculado_em = now() where id = (select id from testes.ids where nome = 'c3');
select testes.falha(format($q$update public.ciclos set status = 'fechado' where id = %L$q$,
	(select id from testes.ids where nome = 'c3')), 'ciclos anteriores');
-- c1 não pode ser reaberto: há ciclos depois dele
select testes.falha(format($q$update public.ciclos set status = 'rascunho' where id = %L$q$,
	(select id from testes.ids where nome = 'c1')), 'mais recente');
-- apagando c2 e c3, c1 volta a ser o mais recente e pode ser reaberto
delete from public.ciclos where id in (select id from testes.ids where nome in ('c2', 'c3'));
update public.ciclos set status = 'rascunho' where id = (select id from testes.ids where nome = 'c1');
select testes.igual((select fechado_em from public.ciclos where id = (select id from testes.ids where nome = 'c1')),
	null::timestamptz, 'reabrir limpa fechado_em');
update public.faturas set valor_fatura = 55 where ciclo_id = (select id from testes.ids where nome = 'c1')
	and unidade_id = (select id from testes.ids where nome = 'u1');

-- ─── 11. o grupo nunca fica sem dono ─────────────────────────────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000a');
select testes.falha($q$update public.grupo_membros set papel = 'editor' where user_id = '00000000-0000-0000-0000-00000000000a'$q$,
	'pelo menos um dono');
select testes.falha($q$delete from public.grupo_membros where user_id = '00000000-0000-0000-0000-00000000000a'$q$,
	'pelo menos um dono');
-- editor não promove a si mesmo
select testes.entrar('00000000-0000-0000-0000-00000000000c');
with x as (update public.grupo_membros set papel = 'dono' where user_id = auth.uid() returning 1)
select testes.igual((select count(*) from x), 0::bigint, 'editor não vira dono');
-- leitor pode sair do grupo
select testes.entrar('00000000-0000-0000-0000-00000000000b');
delete from public.grupo_membros where user_id = auth.uid();
select testes.igual((select count(*) from public.grupos), 0::bigint, 'quem saiu não vê mais');

-- ─── 12. dono apaga o grupo inteiro, mesmo com ciclo fechado ─────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000c');
update public.ciclos set calculado_em = now(), status = 'fechado' where id = (select id from testes.ids where nome = 'c1');
with x as (delete from public.grupos returning 1)
select testes.igual((select count(*) from x), 0::bigint, 'editor não apaga o grupo');
select testes.entrar('00000000-0000-0000-0000-00000000000a');
delete from public.grupos where id = (select id from testes.ids where nome = 'grupo');
reset role;
select testes.igual((select count(*) from public.unidades) + (select count(*) from public.ciclos)
	+ (select count(*) from public.faturas) + (select count(*) from public.resultados)
	+ (select count(*) from public.grupo_membros) + (select count(*) from public.ajustes_saldo), 0::bigint, 'cascata limpa tudo');

-- ─── 13. criador que sai do grupo deixa de vê-lo ─────────────────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000a');
with g as (insert into public.grupos (nome) values ('Grupo 2') returning id)
insert into testes.ids select 'grupo2', id from g;
insert into public.grupo_membros (grupo_id, user_id, papel)
select id, '00000000-0000-0000-0000-00000000000c', 'dono' from testes.ids where nome = 'grupo2';
delete from public.grupo_membros where user_id = auth.uid();
select testes.igual((select count(*) from public.grupos), 0::bigint, 'criador que saiu não vê mais');
select testes.entrar('00000000-0000-0000-0000-00000000000c');
select testes.igual((select count(*) from public.grupos), 1::bigint, 'novo dono continua vendo');

-- ─── 14. gravar_rateio: tudo ou nada, e só para editor/dono ──────────────────
select testes.entrar('00000000-0000-0000-0000-00000000000c');
with g as (insert into public.grupos (nome) values ('Grupo 3') returning id)
insert into testes.ids select 'grupo3', id from g;
with u as (insert into public.unidades (grupo_id, apelido, tipo)
	select id, 'G', 'GERADORA'::public.tipo_unidade from testes.ids where nome = 'grupo3' returning id)
insert into testes.ids select 'g3u1', id from u;
with u as (insert into public.unidades (grupo_id, apelido, tipo)
	select id, 'R', 'RECEPTORA'::public.tipo_unidade from testes.ids where nome = 'grupo3' returning id)
insert into testes.ids select 'g3u2', id from u;
with c as (insert into public.ciclos (grupo_id, leitura_anterior, leitura_atual, geracao_kwh)
	select id, '2026-10-15', '2026-11-16', 1000 from testes.ids where nome = 'grupo3' returning id)
insert into testes.ids select 'g3c1', id from c;
select public.gravar_rateio((select id from testes.ids where nome = 'g3c1'),
	jsonb_build_array(
		jsonb_build_object('unidade_id', (select id from testes.ids where nome = 'g3u1'), 'percentual_cota', 50, 'cota_kwh', 500,
			'autoconsumo_kwh', 200, 'creditos_compensados_kwh', 100, 'uso_solar_kwh', 300, 'saldo_anterior_kwh', 0,
			'saldo_mes_kwh', 200, 'kwh_comprados', 0, 'kwh_vendidos', 100, 'saldo_final_kwh', 100, 'valor_fatura', 50,
			'cosip', 0, 'multas_juros', 0, 'transferencia_liquida', 80, 'custo_final', -30, 'status', 'A_RECEBER'),
		jsonb_build_object('unidade_id', (select id from testes.ids where nome = 'g3u2'), 'percentual_cota', 50, 'cota_kwh', 500,
			'autoconsumo_kwh', 0, 'creditos_compensados_kwh', 600, 'uso_solar_kwh', 600, 'saldo_anterior_kwh', 0,
			'saldo_mes_kwh', -100, 'kwh_comprados', 100, 'kwh_vendidos', 0, 'saldo_final_kwh', 0, 'valor_fatura', 40,
			'cosip', 0, 'multas_juros', 0, 'transferencia_liquida', -80, 'custo_final', 120, 'status', 'A_PAGAR')),
	jsonb_build_array(jsonb_build_object('de_unidade_id', (select id from testes.ids where nome = 'g3u2'),
		'para_unidade_id', (select id from testes.ids where nome = 'g3u1'), 'kwh', 100, 'valor', 80)));
select testes.igual((select count(*) from public.resultados where ciclo_id = (select id from testes.ids where nome = 'g3c1')), 2::bigint, 'gravou resultados');
select testes.igual((select count(*) from public.transferencias where ciclo_id = (select id from testes.ids where nome = 'g3c1')), 1::bigint, 'gravou transferência');
select testes.igual((select calculado_em is not null from public.ciclos where id = (select id from testes.ids where nome = 'g3c1')), true, 'marcou calculado');
-- recálculo substitui (não duplica); erro no meio não deixa nada pela metade
select testes.falha(format($q$select public.gravar_rateio(%L, '[{"unidade_id": "00000000-0000-0000-0000-000000000000"}]'::jsonb, '[]'::jsonb)$q$,
	(select id from testes.ids where nome = 'g3c1')), 'violates');
select testes.igual((select count(*) from public.resultados where ciclo_id = (select id from testes.ids where nome = 'g3c1')), 2::bigint, 'falha não apaga o anterior');
-- outra conta não grava
select testes.entrar('00000000-0000-0000-0000-00000000000b');
select testes.falha(format($q$select public.gravar_rateio(%L, '[]'::jsonb, '[]'::jsonb)$q$,
	(select id from testes.ids where nome = 'g3c1')), 'não encontrado');
-- ciclo fechado não aceita regravar
select testes.entrar('00000000-0000-0000-0000-00000000000c');
update public.ciclos set status = 'fechado' where id = (select id from testes.ids where nome = 'g3c1');
select testes.falha(format($q$select public.gravar_rateio(%L, '[]'::jsonb, '[]'::jsonb)$q$,
	(select id from testes.ids where nome = 'g3c1')), 'Ciclo fechado');

-- ─── convites por e-mail ─────────────────────────────────────────────────────
reset role;
insert into auth.users (id, email, email_confirmed_at) values
	('00000000-0000-0000-0000-00000000000d', 'd@exemplo.test', now()),
	('00000000-0000-0000-0000-00000000000e', 'e@exemplo.test', null);
select testes.entrar('00000000-0000-0000-0000-00000000000a');
with g as (insert into public.grupos (nome) values ('Grupo dos convites') returning id)
insert into testes.ids select 'gc', id from g;
-- e-mail precisa vir em minúsculas e sem espaços (a ação normaliza)
select testes.falha(format($q$insert into public.convites (grupo_id, email) values (%L, 'D@Exemplo.test')$q$,
	(select id from testes.ids where nome = 'gc')), 'convites_email_check');
insert into public.convites (grupo_id, email, papel) values
	((select id from testes.ids where nome = 'gc'), 'd@exemplo.test', 'editor'),
	((select id from testes.ids where nome = 'gc'), 'e@exemplo.test', 'leitor');
select testes.igual((select count(*) from public.convites), 2::bigint, 'dono vê os convites');
-- quem não é dono não vê nem convida
select testes.entrar('00000000-0000-0000-0000-00000000000b');
select testes.igual((select count(*) from public.convites), 0::bigint, 'B não vê convites alheios');
select testes.falha(format($q$insert into public.convites (grupo_id, email) values (%L, 'x@exemplo.test')$q$,
	(select id from testes.ids where nome = 'gc')), 'row-level security');
select testes.igual((select count(*) from public.membros_do_grupo((select id from testes.ids where nome = 'gc'))), 0::bigint,
	'quem não é membro não lista os membros');
-- o convidado não vê o convite, mas ao entrar vira membro com o papel convidado
select testes.entrar('00000000-0000-0000-0000-00000000000d');
select testes.igual((select count(*) from public.convites), 0::bigint, 'convidado não lê a tabela de convites');
select testes.igual(public.aceitar_convites(), 1, 'D aceita o convite');
select testes.igual((select papel::text from public.grupo_membros
	where user_id = auth.uid() and grupo_id = (select id from testes.ids where nome = 'gc')), 'editor', 'D virou editor');
select testes.igual((select count(*) from public.membros_do_grupo((select id from testes.ids where nome = 'gc'))), 2::bigint,
	'membro lista os membros');
select testes.igual((select email from public.membros_do_grupo((select id from testes.ids where nome = 'gc')) where papel = 'dono'),
	'a@exemplo.test', 'lista traz o e-mail');
-- e-mail ainda não confirmado não aceita
select testes.entrar('00000000-0000-0000-0000-00000000000e');
select testes.igual(public.aceitar_convites(), 0, 'e-mail não confirmado não aceita');
-- convite usado some; convidar de novo quem já é membro não muda o papel
select testes.entrar('00000000-0000-0000-0000-00000000000a');
select testes.igual((select count(*) from public.convites where email = 'd@exemplo.test'), 0::bigint, 'convite aceito some');
insert into public.convites (grupo_id, email, papel) values ((select id from testes.ids where nome = 'gc'), 'd@exemplo.test', 'leitor');
select testes.entrar('00000000-0000-0000-0000-00000000000d');
select testes.igual(public.aceitar_convites(), 0, 'já era membro');
select testes.igual((select papel::text from public.grupo_membros
	where user_id = auth.uid() and grupo_id = (select id from testes.ids where nome = 'gc')), 'editor', 'papel mantido');
-- visitante não aceita nada
select testes.entrar(null);
select testes.falha('select public.aceitar_convites()', 'permission denied');

\echo 'TODOS OS TESTES DO PORTAL PASSARAM'
rollback;
