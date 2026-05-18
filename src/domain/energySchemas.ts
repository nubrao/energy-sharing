/**
 * energySchemas.ts
 *
 * Zod schemas e tipos de domínio do módulo "Lucro do Sol".
 * Importados pelo motor de cálculo, pela API e pelo frontend.
 */

import { z } from "zod";

// ─── Sub-schemas ──────────────────────────────────────────────────────────────

export const unidadeGeradoraSchema = z.object({
	id: z.string().min(1, "id da geradora é obrigatório"),
	nome: z.string().min(1, "nome da geradora é obrigatório"),
	/** kWh consumidos da rede elétrica (linhas 0D/0E da fatura da geradora) */
	consumoRede: z.number().nonnegative("consumoRede deve ser ≥ 0"),
	/** kWh injetados pelo inversor na rede no período */
	injecaoRede: z.number().nonnegative("injecaoRede deve ser ≥ 0"),
	/** Valor total da fatura da geradora em R$ */
	valorFatura: z.number().nonnegative("valorFatura deve ser ≥ 0"),
	/** COSIP e taxas fixas municipais em R$ — excluídas do rateio (default 0) */
	cosip: z.number().nonnegative("cosip deve ser ≥ 0").optional().default(0),
	/** Multas e juros por atraso em R$ — excluídos do rateio (default 0) */
	multasJuros: z.number().nonnegative().optional().default(0),
});

export const unidadeReceptoraSchema = z.object({
	id: z.string().min(1, "id da receptora é obrigatório"),
	nome: z.string().min(1, "nome da receptora é obrigatório"),
	/**
	 * kWh brutos de consumo — soma das linhas (0D) Consumo TE e (0E) Consumo
	 * TUSD da fatura Celesc. Representa o consumo total antes dos créditos.
	 */
	consumoBruto: z.number().nonnegative("consumoBruto deve ser ≥ 0"),
	/** Créditos compensados em kWh — apenas informativo, não altera o custo bruto */
	creditosCompensados: z.number().nonnegative().optional(),
	/** Valor total da fatura da receptora em R$ */
	valorFatura: z.number().nonnegative("valorFatura deve ser ≥ 0"),
	/** COSIP e taxas fixas municipais em R$ — excluídas do rateio */
	cosip: z.number().nonnegative("cosip deve ser ≥ 0"),
	/** Multas e juros por atraso em R$ — excluídos do rateio (default 0) */
	multasJuros: z.number().nonnegative().optional().default(0),
});

// ─── Schema principal ─────────────────────────────────────────────────────────

export const EnergyDataSchema = z.object({
	/** Data de início do ciclo de faturamento */
	inicioCiclo: z.coerce.date(),
	/** Data de fim do ciclo de faturamento */
	fimCiclo: z.coerce.date(),
	/** Data em que a geração solar efetivamente começou no ciclo */
	inicioGeracao: z.coerce.date(),

	unidadeGeradora: unidadeGeradoraSchema,

	unidadesReceptoras: z
		.array(unidadeReceptoraSchema)
		.min(1, "Ao menos 1 unidade receptora é necessária"),

	/**
	 * IGUALITARIO  — benefício dividido em partes iguais entre todas as unidades.
	 * PROPORCIONAL — (reservado para implementação futura)
	 */
	configuracaoRateio: z.enum(["IGUALITARIO", "PROPORCIONAL"]),

	/** kWh totais gerados pelo inversor no período (leitura do app do fabricante) */
	geracaoApp: z.number().positive("geracaoApp deve ser > 0"),
	/** Tarifa média por kWh (TE + TUSD combinados) em R$ */
	precoKwh: z.number().positive("precoKwh deve ser > 0"),
});

export type EnergyData = z.infer<typeof EnergyDataSchema>;

// ─── Tipos de resultado ───────────────────────────────────────────────────────

/**
 * Extrato financeiro de uma unidade no período do rateio.
 *
 * `valorDeTransferencia = faturaLiquida − custoJusto`
 *   (+) → status A_RECEBER: a unidade pagou mais do que o justo e deve receber.
 *   (−) → status A_PAGAR:   a unidade pagou menos e deve complementar.
 */
export type ExtractUnit = {
	idUnidade: string;
	nomeUnidade: string;
	tipoUnidade: "GERADORA" | "RECEPTORA";
	/** Custo hipotético sem geração solar em R$ */
	custoBruto: number;
	/** COSIP e taxas municipais da fatura em R$ (excluídos do rateio) */
	cosip: number;
	/** Multas, juros e correção monetária em R$ (excluídos do rateio) */
	multasJuros: number;
	/** Parcela da fatura que entra no rateio (exclui COSIP e multas) em R$ */
	faturaLiquida: number;
	/** Custo justo após divisão igualitária do benefício solar em R$ */
	custoJusto: number;
	/**
	 * Ajuste de caixa necessário para equilibrar o rateio.
	 *   (+) A_RECEBER: unidade deve receber este valor.
	 *   (−) A_PAGAR:   unidade deve pagar este valor.
	 */
	valorDeTransferencia: number;
	status: "A_RECEBER" | "A_PAGAR" | "NADA";
	direcao:
	| "GERADORA_PARA_RECEPTORA"
	| "RECEPTORA_PARA_GERADORA"
	| "RECEPTORAS_PARA_GERADORA"
	| "GERADORA_PARA_RECEPTORAS"
	| "NENHUMA";
};

export type EnergySharingResult = {
	/** kWh consumidos localmente pelo inversor sem passar pela rede */
	autoconsumo: number;
	/**
	 * true quando injecaoRede > geracaoApp (dessincronismo de hardware).
	 * Nesse caso autoconsumo = 15% × injecaoRede.
	 */
	usedFallback: boolean;
	consumoBrutoTotal: number;
	pagamentoRealTotal: number;
	economiaTotal: number;
	beneficioPorUnidade: number;
	configuracaoRateio: "IGUALITARIO" | "PROPORCIONAL";
	/** [geradora, receptora1, receptora2, …] — sempre começa pela geradora */
	extratoUnidades: ExtractUnit[];
};
