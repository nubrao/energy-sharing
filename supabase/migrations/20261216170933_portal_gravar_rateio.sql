-- Grava o resultado de um cálculo de rateio de uma vez só (tudo ou nada):
-- apaga os resultados e transferências anteriores do ciclo, grava os novos e
-- marca o ciclo como calculado. Roda com as permissões de quem chama (RLS vale):
-- só editor ou dono do grupo consegue, e só com o ciclo em rascunho.
create function public.gravar_rateio(p_ciclo_id uuid, p_resultados jsonb, p_transferencias jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
	v_grupo uuid;
begin
	select grupo_id into v_grupo from public.ciclos where id = p_ciclo_id;
	if v_grupo is null then
		raise exception 'Ciclo não encontrado.' using errcode = 'no_data_found';
	end if;

	delete from public.transferencias where ciclo_id = p_ciclo_id;
	delete from public.resultados where ciclo_id = p_ciclo_id;

	insert into public.resultados (grupo_id, ciclo_id, unidade_id, percentual_cota, cota_kwh, autoconsumo_kwh,
		creditos_compensados_kwh, uso_solar_kwh, saldo_anterior_kwh, saldo_mes_kwh, kwh_comprados, kwh_vendidos,
		saldo_final_kwh, valor_fatura, cosip, multas_juros, transferencia_liquida, custo_final, status)
	select v_grupo, p_ciclo_id, r.unidade_id, r.percentual_cota, r.cota_kwh, r.autoconsumo_kwh,
		r.creditos_compensados_kwh, r.uso_solar_kwh, r.saldo_anterior_kwh, r.saldo_mes_kwh, r.kwh_comprados,
		r.kwh_vendidos, r.saldo_final_kwh, r.valor_fatura, r.cosip, r.multas_juros, r.transferencia_liquida,
		r.custo_final, r.status
	from jsonb_to_recordset(p_resultados) as r(unidade_id uuid, percentual_cota numeric, cota_kwh numeric,
		autoconsumo_kwh numeric, creditos_compensados_kwh numeric, uso_solar_kwh numeric, saldo_anterior_kwh numeric,
		saldo_mes_kwh numeric, kwh_comprados numeric, kwh_vendidos numeric, saldo_final_kwh numeric,
		valor_fatura numeric, cosip numeric, multas_juros numeric, transferencia_liquida numeric,
		custo_final numeric, status public.status_resultado);

	insert into public.transferencias (grupo_id, ciclo_id, de_unidade_id, para_unidade_id, kwh, valor)
	select v_grupo, p_ciclo_id, t.de_unidade_id, t.para_unidade_id, t.kwh, t.valor
	from jsonb_to_recordset(coalesce(p_transferencias, '[]'::jsonb))
		as t(de_unidade_id uuid, para_unidade_id uuid, kwh numeric, valor numeric)
	where t.kwh > 0;

	update public.ciclos set calculado_em = now() where id = p_ciclo_id;
	if not found then
		raise exception 'Sem permissão para alterar este ciclo.' using errcode = 'insufficient_privilege';
	end if;
end $$;

revoke all on function public.gravar_rateio(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.gravar_rateio(uuid, jsonb, jsonb) to authenticated;
comment on function public.gravar_rateio(uuid, jsonb, jsonb) is
	'Substitui resultados e transferências do ciclo e marca calculado_em, numa transação.';
