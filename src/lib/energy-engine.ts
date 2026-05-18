/**
 * energy-engine.ts
 *
 * Motor de rateio "Lucro do Sol" — orquestra o cálculo do rateio igualitário
 * do benefício da geração solar entre Unidade Geradora e N Unidades Receptoras.
 *
 * Schemas e tipos: @/domain/energySchemas
 * Helpers matemáticos: @/lib/rateioHelpers
 *
 * Regras de negócio:
 *  - consumoBruto de cada receptora = soma das linhas (0D) Consumo TE +
 *    (0E) Consumo TUSD da fatura Celesc (bruto, antes dos créditos).
 *  - Multas/juros são custo individual — excluídos do rateio.
 *  - COSIP e taxas fixas municipais são excluídas do rateio.
 *  - Fallback: se injecaoRede > geracaoApp, autoconsumo = 15% da injeção.
 *  - IGUALITARIO: benefício dividido em partes iguais entre geradora + receptoras.
 *  - Invariante: Σ valorDeTransferencia = 0 (resíduo de arredondamento corrigido
 *    na geradora).
 */

// Re-exporta os tipos públicos para que importadores de energy-engine
// não precisem conhecer a estrutura interna de pastas.
export type { EnergyData, ExtractUnit, EnergySharingResult } from "@/domain/energySchemas";
export { EnergyDataSchema } from "@/domain/energySchemas";

import type { EnergyData, ExtractUnit, EnergySharingResult } from "@/domain/energySchemas";
import { r2, getStatus, getDirecaoReceptora, getDirecaoGeradora } from "@/lib/rateioHelpers";

/**
 * Calcula o rateio do "Lucro do Sol" entre a unidade geradora e N receptoras.
 *
 * O input deve ter sido validado via `EnergyDataSchema.parse()` para garantir
 * que os defaults (`multasJuros = 0`) estejam aplicados.
 */
export function calculateEnergySharing(data: EnergyData): EnergySharingResult {
	const { unidadeGeradora: g, unidadesReceptoras: receptoras, geracaoApp, precoKwh, configuracaoRateio } = data;

	if (configuracaoRateio === "PROPORCIONAL") {
		throw new Error("Configuração PROPORCIONAL ainda não implementada. Use IGUALITARIO.");
	}

	// ── Passo 1: Autoconsumo ──────────────────────────────────────────────────
	let autoconsumo: number;
	let usedFallback: boolean;

	if (g.injecaoRede > geracaoApp) {
		autoconsumo = r2(0.15 * g.injecaoRede);
		usedFallback = true;
	} else {
		autoconsumo = r2(geracaoApp - g.injecaoRede);
		usedFallback = false;
	}

	// ── Passo 2: Custo Bruto por unidade ─────────────────────────────────────
	const custoBrutoG = r2((g.consumoRede + autoconsumo) * precoKwh);
	const custoBrutosR = receptoras.map((r) => r2(r.consumoBruto * precoKwh));
	const consumoBrutoTotal = r2(custoBrutoG + custoBrutosR.reduce((s, v) => s + v, 0));

	// ── Passo 3: Faturas Líquidas ──────────────────────────────────────────────
	const faturaLiqG = r2(g.valorFatura - g.cosip - g.multasJuros);
	const faturasLiqR = receptoras.map((r) => r2(r.valorFatura - r.cosip - r.multasJuros));
	const pagamentoRealTotal = r2(faturaLiqG + faturasLiqR.reduce((s, v) => s + v, 0));

	// ── Passo 4: Economia Total ────────────────────────────────────────────────
	const economiaTotal = r2(consumoBrutoTotal - pagamentoRealTotal);

	// ── Passo 5: Benefício por unidade (IGUALITARIO) ──────────────────────────
	const nTotal = receptoras.length + 1;
	const beneficioPorUnidade = r2(economiaTotal / nTotal);

	// ── Passo 6: Custo Justo e Transferências ─────────────────────────────────
	const custoJustoG = r2(custoBrutoG - beneficioPorUnidade);
	const custosJustosR = custoBrutosR.map((cb) => r2(cb - beneficioPorUnidade));

	let vdtG = r2(faturaLiqG - custoJustoG);
	const vdtsR = faturasLiqR.map((fl, i) => r2(fl - custosJustosR[i]));

	// Ajuste de resíduo de arredondamento na geradora (garante Σ vdt = 0).
	const sumVdts = r2(vdtG + vdtsR.reduce((s, v) => s + v, 0));
	if (sumVdts !== 0) vdtG = r2(vdtG - sumVdts);

	// ── Monta extrato ─────────────────────────────────────────────────────────
	const extratoGeradora: ExtractUnit = {
		idUnidade: g.id,
		nomeUnidade: g.nome,
		tipoUnidade: "GERADORA",
		custoBruto: custoBrutoG,
		cosip: g.cosip,
		multasJuros: g.multasJuros,
		faturaLiquida: faturaLiqG,
		custoJusto: custoJustoG,
		valorDeTransferencia: vdtG,
		status: getStatus(vdtG),
		direcao: getDirecaoGeradora(vdtG),
	};

	const extratoReceptoras: ExtractUnit[] = receptoras.map((r, i) => ({
		idUnidade: r.id,
		nomeUnidade: r.nome,
		tipoUnidade: "RECEPTORA",
		custoBruto: custoBrutosR[i],
		cosip: r.cosip,
		multasJuros: r.multasJuros,
		faturaLiquida: faturasLiqR[i],
		custoJusto: custosJustosR[i],
		valorDeTransferencia: vdtsR[i],
		status: getStatus(vdtsR[i]),
		direcao: getDirecaoReceptora(vdtsR[i]),
	}));

	return {
		autoconsumo,
		usedFallback,
		consumoBrutoTotal,
		pagamentoRealTotal,
		economiaTotal,
		beneficioPorUnidade,
		configuracaoRateio,
		extratoUnidades: [extratoGeradora, ...extratoReceptoras],
	};
}
