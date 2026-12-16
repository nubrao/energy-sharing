/**
 * Liga o banco do portal ao cálculo de rateio por cota (domain/cotaKwh):
 * monta a entrada a partir das linhas do banco e converte o resultado para gravar.
 */
import type { CotaKwhInput, CotaKwhResultado } from "@/domain/cotaKwh";
import type { Tables } from "@/lib/database.types";

type Ciclo = Pick<Tables<"ciclos">, "geracao_kwh" | "valor_kwh_credito" | "saldo_distribuidora_kwh">;
type Unidade = Pick<Tables<"unidades">, "id" | "apelido" | "tipo" | "percentual_cota" | "ativa">;
type Fatura = Pick<
	Tables<"faturas">,
	| "unidade_id"
	| "injecao_kwh"
	| "creditos_compensados_kwh"
	| "tarifa_credito_kwh"
	| "valor_fatura"
	| "cosip"
	| "multas_juros"
	| "credito_saldo_kwh"
>;

export type Montagem = { ok: true; entrada: CotaKwhInput } | { ok: false; faltando: string[] };

/** Monta a entrada do cálculo. Se faltar dado, diz o quê, em português. */
export function montarEntrada(
	ciclo: Ciclo,
	unidades: Unidade[],
	faturas: Fatura[],
	saldos: { unidade_id: string; saldo_anterior_kwh: number }[],
): Montagem {
	const ativas = unidades.filter((u) => u.ativa);
	const faltando: string[] = [];
	const faturaDe = new Map(faturas.map((f) => [f.unidade_id, f]));
	const geradora = ativas.find((u) => u.tipo === "GERADORA");

	if (!geradora) faltando.push("uma unidade geradora ativa no grupo");
	if (ativas.length < 2) faltando.push("pelo menos 2 unidades ativas no grupo");
	if (!ciclo.geracao_kwh) faltando.push("a geração do ciclo (kWh)");
	for (const u of ativas) if (!faturaDe.has(u.id)) faltando.push(`a fatura de ${u.apelido}`);

	const fGeradora = geradora ? faturaDe.get(geradora.id) : undefined;
	if (fGeradora && fGeradora.injecao_kwh === null) faltando.push(`a energia injetada na fatura de ${geradora!.apelido}`);

	const valorKwh =
		ciclo.valor_kwh_credito ??
		fGeradora?.tarifa_credito_kwh ??
		faturas.find((f) => f.tarifa_credito_kwh !== null)?.tarifa_credito_kwh ??
		null;
	if (!valorKwh) faltando.push("o valor do kWh de crédito (R$/kWh)");

	if (faltando.length) return { ok: false, faltando };

	const saldoDe = new Map(saldos.map((s) => [s.unidade_id, Number(s.saldo_anterior_kwh)]));
	const algumPct = ativas.some((u) => u.percentual_cota !== null);
	// Sem valor digitado no ciclo, usa a soma do saldo de créditos lido nas faturas.
	const saldosFaturas = faturas.filter((f) => f.credito_saldo_kwh !== null && f.credito_saldo_kwh !== undefined);
	const saldoDistribuidora =
		ciclo.saldo_distribuidora_kwh ??
		(saldosFaturas.length ? saldosFaturas.reduce((t, f) => t + Number(f.credito_saldo_kwh), 0) : undefined);

	return {
		ok: true,
		entrada: {
			geracaoKwh: Number(ciclo.geracao_kwh),
			injecaoKwh: Number(fGeradora!.injecao_kwh),
			valorKwh: Number(valorKwh),
			saldoDistribuidoraKwh: saldoDistribuidora ?? undefined,
			unidades: ativas.map((u) => {
				const f = faturaDe.get(u.id)!;
				return {
					id: u.id,
					nome: u.apelido,
					tipo: u.tipo,
					creditosCompensadosKwh: Number(f.creditos_compensados_kwh),
					valorFatura: Number(f.valor_fatura),
					cosip: Number(f.cosip),
					multasJuros: Number(f.multas_juros),
					saldoAnteriorKwh: saldoDe.get(u.id) ?? 0,
					// percentual de todas ou de nenhuma (o cálculo valida a soma de 100%)
					...(algumPct ? { percentualCota: u.percentual_cota ?? undefined } : {}),
				};
			}),
		},
	};
}

/** Converte o resultado do cálculo nos registros que gravar_rateio espera. */
export function paraGravar(r: CotaKwhResultado) {
	return {
		resultados: r.unidades.map((u) => ({
			unidade_id: u.id,
			percentual_cota: u.percentualCota,
			cota_kwh: u.cotaKwh,
			autoconsumo_kwh: u.autoconsumoKwh,
			creditos_compensados_kwh: u.creditosCompensadosKwh,
			uso_solar_kwh: u.usoSolarKwh,
			saldo_anterior_kwh: u.saldoAnteriorKwh,
			saldo_mes_kwh: u.saldoMesKwh,
			kwh_comprados: u.kwhComprados,
			kwh_vendidos: u.kwhVendidos,
			saldo_final_kwh: u.saldoFinalKwh,
			valor_fatura: u.valorFatura,
			cosip: u.cosip,
			multas_juros: u.multasJuros,
			transferencia_liquida: u.transferenciaLiquida,
			custo_final: u.custoFinal,
			status: u.status,
		})),
		transferencias: r.transferencias
			.filter((t) => t.kwh > 0)
			.map((t) => ({ de_unidade_id: t.deId, para_unidade_id: t.paraId, kwh: t.kwh, valor: t.valor })),
	};
}
