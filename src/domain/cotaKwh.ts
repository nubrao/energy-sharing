/**
 * cotaKwh.ts
 *
 * Rateio por COTA DE GERAÇÃO EM kWh com saldo (banco) por unidade.
 *
 * Ideia: a geração do mês é dividida em cotas (50/50 por padrão). Cada unidade
 * "gasta" da sua cota a energia solar que efetivamente usou:
 *
 *   - Geradora:  autoconsumo (geração − injeção, nunca passa pelo medidor)
 *                + créditos compensados na própria UC (linhas "EI mUC")
 *   - Receptora: créditos compensados na UC (linhas "EI oUC")
 *
 * O que sobra da cota vai para o saldo da unidade (créditos guardados na
 * distribuidora, válidos por 60 meses). Quando uma unidade usa mais do que a
 * sua cota + saldo, ela "compra" os kWh que faltaram de quem tem saldo
 * positivo, pelo valor do kWh compensado (TE + TUSD compensada).
 *
 * Cada unidade continua pagando a sua própria fatura (custo mínimo, Fio B não
 * compensado, impostos, COSIP, multas). O acerto entre as casas acontece só
 * em kWh de energia solar usados acima da cota.
 *
 * Invariantes:
 *   Σ transferenciaLiquida = 0
 *   Σ saldoFinal = Σ saldoAnterior + geração − Σ usoSolar   (± arredondamento)
 */

import { z } from "zod";

const r2 = (v: number) => Math.round(v * 100) / 100;

// ─── Schemas ──────────────────────────────────────────────────────────────────

export const unidadeCotaSchema = z.object({
	id: z.string().min(1),
	nome: z.string().min(1),
	tipo: z.enum(["GERADORA", "RECEPTORA"]),
	/** kWh compensados com créditos solares na fatura (linhas "(12) EI … TE") */
	creditosCompensadosKwh: z.number().nonnegative("créditos compensados devem ser ≥ 0"),
	/** Valor total da fatura (R$) — informativo; cada casa paga a sua */
	valorFatura: z.number().nonnegative().default(0),
	cosip: z.number().nonnegative().default(0),
	multasJuros: z.number().nonnegative().default(0),
	/** Saldo da unidade no banco de kWh antes deste ciclo (pode ser negativo) */
	saldoAnteriorKwh: z.number().default(0),
	/** Percentual da geração que cabe a esta unidade. Omitido = partes iguais. */
	percentualCota: z.number().positive().max(100).optional(),
});

export const CotaKwhInputSchema = z
	.object({
		/** Geração do inversor no MESMO período das leituras da fatura (kWh) */
		geracaoKwh: z.number().positive("geração deve ser > 0"),
		/** Energia injetada na rede (medidor da geradora, kWh) */
		injecaoKwh: z.number().nonnegative("injeção deve ser ≥ 0"),
		/** Valor de 1 kWh de crédito (R$/kWh) — TE + TUSD compensadas */
		valorKwh: z.number().positive("valor do kWh deve ser > 0"),
		/** Opcional: saldo de créditos informado pela distribuidora, para conferência */
		saldoDistribuidoraKwh: z.number().nonnegative().optional(),
		unidades: z.array(unidadeCotaSchema).min(2, "Pelo menos 2 unidades são necessárias"),
	})
	.superRefine((data, ctx) => {
		const geradoras = data.unidades.filter((u) => u.tipo === "GERADORA").length;
		if (geradoras !== 1) {
			ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Deve haver exatamente 1 unidade geradora" });
		}
		const comPct = data.unidades.filter((u) => u.percentualCota !== undefined);
		if (comPct.length > 0) {
			if (comPct.length !== data.unidades.length) {
				ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Informe o percentual de todas as unidades ou de nenhuma" });
			} else {
				const soma = comPct.reduce((s, u) => s + (u.percentualCota ?? 0), 0);
				if (Math.abs(soma - 100) > 0.01) {
					ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Os percentuais somam ${r2(soma)}% (devem somar 100%)` });
				}
			}
		}
	});

export type CotaKwhInput = z.input<typeof CotaKwhInputSchema>;
export type CotaKwhData = z.output<typeof CotaKwhInputSchema>;

// ─── Resultado ────────────────────────────────────────────────────────────────

export type UnidadeCotaResultado = {
	id: string;
	nome: string;
	tipo: "GERADORA" | "RECEPTORA";
	percentualCota: number;
	/** kWh da geração do mês que cabem a esta unidade */
	cotaKwh: number;
	/** Só geradora: geração − injeção */
	autoconsumoKwh: number;
	creditosCompensadosKwh: number;
	/** Energia solar efetivamente usada pela unidade (autoconsumo + créditos) */
	usoSolarKwh: number;
	saldoAnteriorKwh: number;
	/** cota − uso do mês (+ sobrou / − usou além da cota) */
	saldoMesKwh: number;
	kwhComprados: number;
	kwhVendidos: number;
	/** Saldo para levar ao próximo ciclo */
	saldoFinalKwh: number;
	valorFatura: number;
	cosip: number;
	multasJuros: number;
	/** (+) recebe da(s) outra(s) unidade(s) · (−) paga */
	transferenciaLiquida: number;
	/** Custo efetivo do mês: fatura + o que paga − o que recebe */
	custoFinal: number;
	status: "A_RECEBER" | "A_PAGAR" | "NADA";
};

export type TransferenciaCota = {
	deId: string;
	deNome: string;
	paraId: string;
	paraNome: string;
	kwh: number;
	valor: number;
};

export type CotaKwhResultado = {
	geracaoKwh: number;
	injecaoKwh: number;
	autoconsumoKwh: number;
	usoSolarTotalKwh: number;
	/** Geração não usada no mês (foi para o banco de créditos) */
	sobraMesKwh: number;
	valorKwh: number;
	/** Σ saldoFinal — deve bater com o saldo de créditos da distribuidora */
	saldoTotalKwh: number;
	unidades: UnidadeCotaResultado[];
	transferencias: TransferenciaCota[];
	warnings: string[];
};

// ─── Cálculo ──────────────────────────────────────────────────────────────────

export function calcularRateioCota(input: CotaKwhInput): CotaKwhResultado {
	const data = CotaKwhInputSchema.parse(input);
	const { geracaoKwh, injecaoKwh, valorKwh, unidades } = data;
	const warnings: string[] = [];

	const autoconsumoKwh = r2(geracaoKwh - injecaoKwh);
	if (autoconsumoKwh < 0) {
		throw new Error(
			`A geração do inversor (${geracaoKwh} kWh) é menor que a energia injetada na fatura (${injecaoKwh} kWh). ` +
			"Confira se o período do app é o mesmo das leituras da fatura."
		);
	}

	const n = unidades.length;
	const base = unidades.map((u) => {
		const pct = u.percentualCota ?? 100 / n;
		const cotaKwh = r2((geracaoKwh * pct) / 100);
		const auto = u.tipo === "GERADORA" ? autoconsumoKwh : 0;
		const usoSolarKwh = r2(auto + u.creditosCompensadosKwh);
		const saldoMesKwh = r2(cotaKwh - usoSolarKwh);
		const saldoPre = r2(u.saldoAnteriorKwh + saldoMesKwh);
		return { u, pct, cotaKwh, auto, usoSolarKwh, saldoMesKwh, saldoPre };
	});

	// ── Acerto: quem ficou negativo compra de quem tem saldo positivo ─────────
	const devedores = base.filter((b) => b.saldoPre < 0);
	const credores = base.filter((b) => b.saldoPre > 0);
	const totalDeficit = devedores.reduce((s, b) => s - b.saldoPre, 0);
	const totalCredito = credores.reduce((s, b) => s + b.saldoPre, 0);
	const kwhAcertados = Math.min(totalDeficit, totalCredito);

	const comprados = new Map<string, number>();
	const vendidos = new Map<string, number>();
	const transferencias: TransferenciaCota[] = [];

	if (kwhAcertados > 0) {
		const fracao = kwhAcertados / totalDeficit;
		for (const d of devedores) {
			for (const c of credores) {
				const kwh = r2(-d.saldoPre * fracao * (c.saldoPre / totalCredito));
				if (kwh <= 0) continue;
				const valor = r2(kwh * valorKwh);
				transferencias.push({ deId: d.u.id, deNome: d.u.nome, paraId: c.u.id, paraNome: c.u.nome, kwh, valor });
				comprados.set(d.u.id, r2((comprados.get(d.u.id) ?? 0) + kwh));
				vendidos.set(c.u.id, r2((vendidos.get(c.u.id) ?? 0) + kwh));
			}
		}
	}

	if (totalDeficit - kwhAcertados > 0.01) {
		warnings.push(
			`As unidades usaram ${r2(totalDeficit - kwhAcertados)} kWh de crédito além da geração e dos saldos registrados. ` +
			"Provavelmente o saldo anterior está subestimado (créditos antigos que não foram lançados)."
		);
	}

	const resultados: UnidadeCotaResultado[] = base.map((b) => {
		const kwhComprados = comprados.get(b.u.id) ?? 0;
		const kwhVendidos = vendidos.get(b.u.id) ?? 0;
		const recebe = transferencias.filter((t) => t.paraId === b.u.id).reduce((s, t) => s + t.valor, 0);
		const paga = transferencias.filter((t) => t.deId === b.u.id).reduce((s, t) => s + t.valor, 0);
		const transferenciaLiquida = r2(recebe - paga);
		return {
			id: b.u.id,
			nome: b.u.nome,
			tipo: b.u.tipo,
			percentualCota: r2(b.pct),
			cotaKwh: b.cotaKwh,
			autoconsumoKwh: b.auto,
			creditosCompensadosKwh: b.u.creditosCompensadosKwh,
			usoSolarKwh: b.usoSolarKwh,
			saldoAnteriorKwh: b.u.saldoAnteriorKwh,
			saldoMesKwh: b.saldoMesKwh,
			kwhComprados,
			kwhVendidos,
			saldoFinalKwh: r2(b.saldoPre + kwhComprados - kwhVendidos),
			valorFatura: b.u.valorFatura,
			cosip: b.u.cosip,
			multasJuros: b.u.multasJuros,
			transferenciaLiquida,
			custoFinal: r2(b.u.valorFatura - transferenciaLiquida),
			status: transferenciaLiquida > 0 ? "A_RECEBER" : transferenciaLiquida < 0 ? "A_PAGAR" : "NADA",
		};
	});

	const usoSolarTotalKwh = r2(base.reduce((s, b) => s + b.usoSolarKwh, 0));
	const saldoTotalKwh = r2(resultados.reduce((s, r) => s + r.saldoFinalKwh, 0));

	if (valorKwh < 0.2 || valorKwh > 2) {
		warnings.push(`Valor do kWh fora do intervalo esperado (R$ 0,20–2,00): R$ ${valorKwh.toFixed(4)}.`);
	}
	if (data.saldoDistribuidoraKwh !== undefined) {
		const diff = Math.abs(data.saldoDistribuidoraKwh - saldoTotalKwh);
		if (diff > Math.max(10, data.saldoDistribuidoraKwh * 0.05)) {
			warnings.push(
				`A soma dos saldos (${saldoTotalKwh} kWh) difere do saldo de créditos da distribuidora ` +
				`(${data.saldoDistribuidoraKwh} kWh). Ajuste o saldo anterior das unidades ou confira o período da geração.`
			);
		}
	}

	return {
		geracaoKwh,
		injecaoKwh,
		autoconsumoKwh,
		usoSolarTotalKwh,
		sobraMesKwh: r2(geracaoKwh - usoSolarTotalKwh),
		valorKwh,
		saldoTotalKwh,
		unidades: resultados,
		transferencias,
		warnings,
	};
}
