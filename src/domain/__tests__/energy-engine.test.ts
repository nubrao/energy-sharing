/**
 * energy-engine.test.ts — v2 (SaaS, N unidades receptoras)
 *
 * Convenção de sinais:
 *   valorDeTransferencia = faturaLiquida − custoJusto
 *   (+) → A_RECEBER: a unidade overpaid e deve receber de volta.
 *   (−) → A_PAGAR:   a unidade underpaid e deve pagar.
 */

import { describe, it, expect } from "vitest";
import {
	EnergyDataSchema,
	calculateEnergySharing,
} from "@/lib/energy-engine";

// ─── Helper ──────────────────────────────────────────────────────────────────

/** Valida com o schema (aplicando defaults) e então calcula. */
function calc(raw: unknown) {
	return calculateEnergySharing(EnergyDataSchema.parse(raw));
}

// ─── Fixtures ────────────────────────────────────────────────────────────────
//
// BASE_1R — 1 receptora (cenário controlado)
// ─────────────────────────────────────────
// geracaoApp=600, injecaoRede=500 → autoconsumo=100
// geradora:   consumoRede=200, valorFatura=R$100
// receptora1: consumoBruto=400, valorFatura=R$150, cosip=R$20
// precoKwh=R$0,844
//
// Trace:
//   custoBrutoG  = (200+100)×0.844 = R$253,20
//   custoBrutoR1 = 400×0.844       = R$337,60
//   consumoBrutoTotal              = R$590,80
//   faturaLiqG   = 100             = R$100,00
//   faturaLiqR1  = 150-20          = R$130,00
//   pagamentoRealTotal             = R$230,00
//   economiaTotal = 590.8-230      = R$360,80
//   beneficio     = 360.8/2        = R$180,40
//   custoJustoG   = 253.2-180.4    = R$ 72,80
//   custoJustoR1  = 337.6-180.4    = R$157,20
//   vdtG  = 100-72.8               = +R$ 27,20  → A_RECEBER → RECEPTORAS_PARA_GERADORA
//   vdtR1 = 130-157.2              = −R$ 27,20  → A_PAGAR   → RECEPTORA_PARA_GERADORA
//   Σ vdt = 0 ✓

const BASE_1R = {
	inicioCiclo: "2026-02-13",
	fimCiclo: "2026-03-17",
	inicioGeracao: "2026-02-27",
	configuracaoRateio: "IGUALITARIO",
	geracaoApp: 600,
	precoKwh: 0.844,
	unidadeGeradora: {
		id: "geradora",
		nome: "Casa A",
		consumoRede: 200,
		injecaoRede: 500,
		valorFatura: 100,
	},
	unidadesReceptoras: [
		{
			id: "receptora-1",
			nome: "Casa B",
			consumoBruto: 400,
			valorFatura: 150,
			cosip: 20,
		},
	],
} as const;

// BASE_2R — 2 receptoras
// ──────────────────────
// geracaoApp=900, injecaoRede=720 → autoconsumo=180
// geradora:   consumoRede=150, valorFatura=R$80
// receptora1: consumoBruto=400, valorFatura=R$140, cosip=R$15
// receptora2: consumoBruto=300, valorFatura=R$120, cosip=R$10
// precoKwh=R$0,844
//
// Trace:
//   custoBrutoG  = (150+180)×0.844 = R$278,52
//   custoBrutoR1 = 400×0.844       = R$337,60
//   custoBrutoR2 = 300×0.844       = R$253,20
//   consumoBrutoTotal              = R$869,32
//   faturaLiqG   = 80              = R$ 80,00
//   faturaLiqR1  = 140-15          = R$125,00
//   faturaLiqR2  = 120-10          = R$110,00
//   pagamentoRealTotal             = R$315,00
//   economiaTotal = 869.32-315     = R$554,32
//   beneficio     = 554.32/3       = R$184,77  (arredondado)
//   custoJustoG   = 278.52-184.77  = R$ 93,75
//   custoJustoR1  = 337.6-184.77   = R$152,83
//   custoJustoR2  = 253.2-184.77   = R$ 68,43
//   vdtG_before = 80-93.75         = −R$13,75
//   vdtR1 = 125-152.83             = −R$27,83
//   vdtR2 = 110-68.43              = +R$41,57
//   Σ = -0.01 → resíduo ajustado na geradora:
//   vdtG_after = -13.75-(-0.01)    = −R$13,74  → A_PAGAR → GERADORA_PARA_RECEPTORAS
//   Σ vdt = -13.74-27.83+41.57 = 0 ✓

const BASE_2R = {
	inicioCiclo: "2026-02-13",
	fimCiclo: "2026-03-17",
	inicioGeracao: "2026-02-27",
	configuracaoRateio: "IGUALITARIO",
	geracaoApp: 900,
	precoKwh: 0.844,
	unidadeGeradora: {
		id: "geradora",
		nome: "Casa A",
		consumoRede: 150,
		injecaoRede: 720,
		valorFatura: 80,
	},
	unidadesReceptoras: [
		{
			id: "receptora-1",
			nome: "Casa B",
			consumoBruto: 400,
			valorFatura: 140,
			cosip: 15,
		},
		{
			id: "receptora-2",
			nome: "Casa C",
			consumoBruto: 300,
			valorFatura: 120,
			cosip: 10,
		},
	],
} as const;

// REAL — cenário real fev/mar 2026 (1 receptora, 19 dias de geração)
// ──────────────────────────────────────────────────────────────────
// geracaoApp=801.27, injecaoRede=651 → autoconsumo=150.27
// geradora:   consumoRede=85, valorFatura=R$62,40
// receptora1: consumoBruto=562, valorFatura=R$210,50, cosip=R$19,80
// precoKwh=R$0,844
//
// Trace:
//   custoBrutoG  = (85+150.27)×0.844 = R$198,57
//   custoBrutoR1 = 562×0.844         = R$474,33
//   consumoBrutoTotal                = R$672,90
//   faturaLiqG   = 62.4              = R$ 62,40
//   faturaLiqR1  = 210.5-19.8        = R$190,70
//   pagamentoRealTotal               = R$253,10
//   economiaTotal = 672.9-253.1      = R$419,80
//   beneficio     = 419.8/2          = R$209,90
//   custoJustoG   = 198.57-209.9     = −R$ 11,33
//   custoJustoR1  = 474.33-209.9     = R$264,43
//   vdtG  = 62.4-(-11.33)            = +R$ 73,73  → A_RECEBER → RECEPTORAS_PARA_GERADORA
//   vdtR1 = 190.7-264.43             = −R$ 73,73  → A_PAGAR   → RECEPTORA_PARA_GERADORA
//   Σ vdt = 0 ✓

const REAL = {
	inicioCiclo: "2026-02-13",
	fimCiclo: "2026-03-17",
	inicioGeracao: "2026-02-27",
	configuracaoRateio: "IGUALITARIO",
	geracaoApp: 801.27,
	precoKwh: 0.844,
	unidadeGeradora: {
		id: "casa-a",
		nome: "Casa A — Geradora",
		consumoRede: 85,
		injecaoRede: 651,
		valorFatura: 62.4,
	},
	unidadesReceptoras: [
		{
			id: "casa-b",
			nome: "Casa B — Receptora",
			consumoBruto: 562,
			valorFatura: 210.5,
			cosip: 19.8,
		},
	],
} as const;

// ─── 1. Schema — validação ────────────────────────────────────────────────────

describe("EnergyDataSchema — validação", () => {
	it("aceita input mínimo válido (1 receptora, sem campos opcionais)", () => {
		expect(EnergyDataSchema.safeParse(BASE_1R).success).toBe(true);
	});

	it("aplica default 0 para multasJuros ausentes (geradora e receptora)", () => {
		const parsed = EnergyDataSchema.parse(BASE_1R);
		expect(parsed.unidadeGeradora.multasJuros).toBe(0);
		expect(parsed.unidadesReceptoras[0].multasJuros).toBe(0);
	});

	it("aceita creditosCompensados como campo opcional", () => {
		const withCredits = {
			...BASE_1R,
			unidadesReceptoras: [
				{ ...BASE_1R.unidadesReceptoras[0], creditosCompensados: 150 },
			],
		};
		expect(EnergyDataSchema.safeParse(withCredits).success).toBe(true);
	});

	it("rejeita array de receptoras vazio", () => {
		expect(
			EnergyDataSchema.safeParse({ ...BASE_1R, unidadesReceptoras: [] }).success
		).toBe(false);
	});

	it("rejeita geracaoApp = 0", () => {
		expect(EnergyDataSchema.safeParse({ ...BASE_1R, geracaoApp: 0 }).success).toBe(false);
	});

	it("rejeita geracaoApp negativo", () => {
		expect(EnergyDataSchema.safeParse({ ...BASE_1R, geracaoApp: -1 }).success).toBe(false);
	});

	it("rejeita precoKwh = 0", () => {
		expect(EnergyDataSchema.safeParse({ ...BASE_1R, precoKwh: 0 }).success).toBe(false);
	});

	it("rejeita consumoRede negativo na geradora", () => {
		expect(
			EnergyDataSchema.safeParse({
				...BASE_1R,
				unidadeGeradora: { ...BASE_1R.unidadeGeradora, consumoRede: -1 },
			}).success
		).toBe(false);
	});

	it("rejeita injecaoRede negativa", () => {
		expect(
			EnergyDataSchema.safeParse({
				...BASE_1R,
				unidadeGeradora: { ...BASE_1R.unidadeGeradora, injecaoRede: -5 },
			}).success
		).toBe(false);
	});

	it("rejeita consumoBruto negativo na receptora", () => {
		expect(
			EnergyDataSchema.safeParse({
				...BASE_1R,
				unidadesReceptoras: [{ ...BASE_1R.unidadesReceptoras[0], consumoBruto: -10 }],
			}).success
		).toBe(false);
	});

	it("rejeita cosip negativo", () => {
		expect(
			EnergyDataSchema.safeParse({
				...BASE_1R,
				unidadesReceptoras: [{ ...BASE_1R.unidadesReceptoras[0], cosip: -1 }],
			}).success
		).toBe(false);
	});

	it("rejeita multasJuros negativo na geradora", () => {
		expect(
			EnergyDataSchema.safeParse({
				...BASE_1R,
				unidadeGeradora: { ...BASE_1R.unidadeGeradora, multasJuros: -10 },
			}).success
		).toBe(false);
	});

	it("rejeita data de inicioCiclo inválida", () => {
		expect(
			EnergyDataSchema.safeParse({ ...BASE_1R, inicioCiclo: "nao-e-data" }).success
		).toBe(false);
	});

	it("rejeita configuracaoRateio desconhecida", () => {
		expect(
			EnergyDataSchema.safeParse({ ...BASE_1R, configuracaoRateio: "OUTRO" }).success
		).toBe(false);
	});
});

// ─── 2. Autoconsumo — caminho normal ─────────────────────────────────────────

describe("calculateEnergySharing — autoconsumo (caminho normal)", () => {
	it("autoconsumo = geracaoApp − injecaoRede quando injecao < geracao", () => {
		const r = calc(BASE_1R); // injecao=500 < geracao=600
		expect(r.autoconsumo).toBe(100);
		expect(r.usedFallback).toBe(false);
	});

	it("autoconsumo = 0 quando injecao === geracao", () => {
		const r = calc({ ...BASE_1R, geracaoApp: 500 });
		expect(r.autoconsumo).toBe(0);
		expect(r.usedFallback).toBe(false);
	});
});

// ─── 3. Autoconsumo — fallback (injecao > geracao) ───────────────────────────

describe("calculateEnergySharing — fallback de autoconsumo", () => {
	// injecaoRede=700 > geracaoApp=600 → fallback: 15% × 700 = 105
	const FALLBACK = {
		...BASE_1R,
		geracaoApp: 600,
		unidadeGeradora: { ...BASE_1R.unidadeGeradora, injecaoRede: 700 },
	};

	it("ativa usedFallback quando injecaoRede > geracaoApp", () => {
		expect(calc(FALLBACK).usedFallback).toBe(true);
	});

	it("autoconsumo = 15% × injecaoRede no fallback", () => {
		expect(calc(FALLBACK).autoconsumo).toBe(105); // 0.15 × 700
	});

	it("custoBruto da geradora usa autoconsumo do fallback", () => {
		// (200+105) × 0.844 = 305 × 0.844 = 257.42
		expect(calc(FALLBACK).extratoUnidades[0].custoBruto).toBe(257.42);
	});
});

// ─── 4. Algoritmo completo — 1 receptora (passo a passo) ─────────────────────

describe("calculateEnergySharing — algoritmo completo (1 receptora)", () => {
	const r = calc(BASE_1R);
	const [g, r1] = r.extratoUnidades;

	it("extratoUnidades tem 2 entradas [geradora, receptora]", () => {
		expect(r.extratoUnidades).toHaveLength(2);
	});

	it("primeira entrada é a geradora", () => {
		expect(g.tipoUnidade).toBe("GERADORA");
		expect(g.idUnidade).toBe("geradora");
	});

	it("segunda entrada é a receptora", () => {
		expect(r1.tipoUnidade).toBe("RECEPTORA");
		expect(r1.idUnidade).toBe("receptora-1");
	});

	it("autoconsumo = 100 kWh", () => { expect(r.autoconsumo).toBe(100); });
	it("custoBrutoG = R$253,20", () => { expect(g.custoBruto).toBe(253.2); });
	it("custoBrutoR1 = R$337,60", () => { expect(r1.custoBruto).toBe(337.6); });
	it("consumoBrutoTotal = R$590,80", () => { expect(r.consumoBrutoTotal).toBe(590.8); });
	it("faturaLiquidaG = R$100,00", () => { expect(g.faturaLiquida).toBe(100); });
	it("faturaLiquidaR1 = R$130,00 (150 − cosip 20)", () => { expect(r1.faturaLiquida).toBe(130); });
	it("pagamentoRealTotal = R$230,00", () => { expect(r.pagamentoRealTotal).toBe(230); });
	it("economiaTotal = R$360,80", () => { expect(r.economiaTotal).toBe(360.8); });
	it("beneficioPorUnidade = R$180,40", () => { expect(r.beneficioPorUnidade).toBe(180.4); });
	it("custoJustoG = R$72,80", () => { expect(g.custoJusto).toBe(72.8); });
	it("custoJustoR1 = R$157,20", () => { expect(r1.custoJusto).toBe(157.2); });

	it("geradora: vdt=+R$27,20, status A_RECEBER, RECEPTORAS_PARA_GERADORA", () => {
		expect(g.valorDeTransferencia).toBe(27.2);
		expect(g.status).toBe("A_RECEBER");
		expect(g.direcao).toBe("RECEPTORAS_PARA_GERADORA");
	});

	it("receptora: vdt=−R$27,20, status A_PAGAR, RECEPTORA_PARA_GERADORA", () => {
		expect(r1.valorDeTransferencia).toBe(-27.2);
		expect(r1.status).toBe("A_PAGAR");
		expect(r1.direcao).toBe("RECEPTORA_PARA_GERADORA");
	});
});

// ─── 5. Algoritmo — 2 receptoras ─────────────────────────────────────────────

describe("calculateEnergySharing — 2 receptoras (divisão por 3)", () => {
	const r = calc(BASE_2R);
	const [g, r1, r2] = r.extratoUnidades;

	it("extratoUnidades tem 3 entradas", () => {
		expect(r.extratoUnidades).toHaveLength(3);
	});

	it("consumoBrutoTotal = R$869,32", () => { expect(r.consumoBrutoTotal).toBe(869.32); });
	it("economiaTotal = R$554,32", () => { expect(r.economiaTotal).toBe(554.32); });
	it("beneficioPorUnidade = R$184,77 (554.32÷3, arredondado)", () => {
		expect(r.beneficioPorUnidade).toBe(184.77);
	});

	it("vdtG ajustado por resíduo = −R$13,74 → A_PAGAR → GERADORA_PARA_RECEPTORAS", () => {
		expect(g.valorDeTransferencia).toBe(-13.74);
		expect(g.status).toBe("A_PAGAR");
		expect(g.direcao).toBe("GERADORA_PARA_RECEPTORAS");
	});

	it("vdtR1 = −R$27,83 → A_PAGAR → RECEPTORA_PARA_GERADORA", () => {
		expect(r1.valorDeTransferencia).toBe(-27.83);
		expect(r1.status).toBe("A_PAGAR");
		expect(r1.direcao).toBe("RECEPTORA_PARA_GERADORA");
	});

	it("vdtR2 = +R$41,57 → A_RECEBER → GERADORA_PARA_RECEPTORA", () => {
		expect(r2.valorDeTransferencia).toBe(41.57);
		expect(r2.status).toBe("A_RECEBER");
		expect(r2.direcao).toBe("GERADORA_PARA_RECEPTORA");
	});
});

// ─── 6. Invariantes ──────────────────────────────────────────────────────────

describe("calculateEnergySharing — invariantes", () => {
	it("Σ valorDeTransferencia = 0 (zero-sum) — 1 receptora", () => {
		const r = calc(BASE_1R);
		const sum = r.extratoUnidades.reduce((s, u) => s + u.valorDeTransferencia, 0);
		expect(Math.round(sum * 100) / 100).toBe(0);
	});

	it("Σ valorDeTransferencia = 0 (zero-sum) — 2 receptoras (com ajuste de resíduo)", () => {
		const r = calc(BASE_2R);
		const sum = r.extratoUnidades.reduce((s, u) => s + u.valorDeTransferencia, 0);
		expect(Math.round(sum * 100) / 100).toBe(0);
	});

	it("Σ custoJusto = Σ faturaLiquida — 1 receptora", () => {
		const r = calc(BASE_1R);
		const sumJ = r.extratoUnidades.reduce((s, u) => s + u.custoJusto, 0);
		const sumF = r.extratoUnidades.reduce((s, u) => s + u.faturaLiquida, 0);
		expect(sumJ).toBeCloseTo(sumF, 2);
	});

	it("Σ custoJusto = Σ faturaLiquida — 2 receptoras", () => {
		const r = calc(BASE_2R);
		const sumJ = r.extratoUnidades.reduce((s, u) => s + u.custoJusto, 0);
		const sumF = r.extratoUnidades.reduce((s, u) => s + u.faturaLiquida, 0);
		// Tolerância de 1 centavo: beneficioPorUnidade é arredondado em cada passo,
		// então (N+1) × r2(economia/(N+1)) pode diferir da economia exata em até 0,01.
		expect(Math.abs(sumJ - sumF)).toBeLessThanOrEqual(0.01);
	});

	it("invariante se mantém com fallback de autoconsumo ativo", () => {
		const r = calc({
			...BASE_1R,
			unidadeGeradora: { ...BASE_1R.unidadeGeradora, injecaoRede: 700 },
		});
		const sum = r.extratoUnidades.reduce((s, u) => s + u.valorDeTransferencia, 0);
		expect(Math.round(sum * 100) / 100).toBe(0);
	});
});

// ─── 7. COSIP excluído do rateio ─────────────────────────────────────────────

describe("calculateEnergySharing — COSIP excluído", () => {
	it("custoBruto da receptora não é afetado pelo cosip", () => {
		const r = calc({
			...BASE_1R,
			unidadesReceptoras: [{ ...BASE_1R.unidadesReceptoras[0], cosip: 50 }],
		});
		// consumoBruto=400 × 0.844 = 337.6 — inalterado
		expect(r.extratoUnidades[1].custoBruto).toBe(337.6);
	});

	it("faturaLiquida da receptora reflete a mudança de cosip", () => {
		const r = calc({
			...BASE_1R,
			unidadesReceptoras: [{ ...BASE_1R.unidadesReceptoras[0], cosip: 50 }],
		});
		expect(r.extratoUnidades[1].faturaLiquida).toBe(100); // 150 − 50
	});
});

// ─── 8. Multas e juros excluídos ─────────────────────────────────────────────

describe("calculateEnergySharing — multas/juros excluídos", () => {
	it("faturaLiquida da geradora exclui multasJuros", () => {
		const r = calc({
			...BASE_1R,
			unidadeGeradora: { ...BASE_1R.unidadeGeradora, multasJuros: 15 },
		});
		expect(r.extratoUnidades[0].faturaLiquida).toBe(85); // 100 − 15
	});

	it("faturaLiquida da receptora exclui cosip + multasJuros", () => {
		const r = calc({
			...BASE_1R,
			unidadesReceptoras: [
				{ ...BASE_1R.unidadesReceptoras[0], cosip: 20, multasJuros: 8 },
			],
		});
		expect(r.extratoUnidades[1].faturaLiquida).toBe(122); // 150 − 20 − 8
	});

	it("custoBruto não é afetado por multas", () => {
		const r = calc({
			...BASE_1R,
			unidadeGeradora: { ...BASE_1R.unidadeGeradora, multasJuros: 15 },
			unidadesReceptoras: [{ ...BASE_1R.unidadesReceptoras[0], multasJuros: 8 }],
		});
		expect(r.extratoUnidades[0].custoBruto).toBe(253.2); // inalterado
		expect(r.extratoUnidades[1].custoBruto).toBe(337.6); // inalterado
	});
});

// ─── 9. PROPORCIONAL — deve lançar erro ──────────────────────────────────────

describe("calculateEnergySharing — PROPORCIONAL não implementado", () => {
	it("lança erro ao usar configuracaoRateio PROPORCIONAL", () => {
		const data = EnergyDataSchema.parse({ ...BASE_1R, configuracaoRateio: "PROPORCIONAL" });
		expect(() => calculateEnergySharing(data)).toThrow(/PROPORCIONAL/);
	});
});

// ─── 10. Cenário real: fev/mar 2026, 19 dias de geração ──────────────────────

describe("calculateEnergySharing — cenário real (801,27 kWh / R$0,844)", () => {
	const r = calc(REAL);
	const [g, r1] = r.extratoUnidades;

	it("não usa fallback (injecao=651 < geracao=801.27)", () => {
		expect(r.usedFallback).toBe(false);
	});

	it("extratoUnidades tem 2 entradas", () => { expect(r.extratoUnidades).toHaveLength(2); });
	it("autoconsumo = 150,27 kWh", () => { expect(r.autoconsumo).toBe(150.27); });
	it("custoBrutoG = R$198,57", () => { expect(g.custoBruto).toBe(198.57); });
	it("custoBrutoR1 = R$474,33", () => { expect(r1.custoBruto).toBe(474.33); });
	it("consumoBrutoTotal = R$672,90", () => { expect(r.consumoBrutoTotal).toBe(672.9); });
	it("faturaLiquidaG = R$62,40", () => { expect(g.faturaLiquida).toBe(62.4); });
	it("faturaLiquidaR1 = R$190,70 (210,50 − cosip 19,80)", () => { expect(r1.faturaLiquida).toBe(190.7); });
	it("pagamentoRealTotal = R$253,10", () => { expect(r.pagamentoRealTotal).toBe(253.1); });
	it("economiaTotal = R$419,80", () => { expect(r.economiaTotal).toBe(419.8); });
	it("beneficioPorUnidade = R$209,90", () => { expect(r.beneficioPorUnidade).toBe(209.9); });

	it("custoJusto da geradora = −R$11,33 (benefício supera custo bruto)", () => {
		expect(g.custoJusto).toBe(-11.33);
	});

	it("custoJusto da receptora = R$264,43", () => {
		expect(r1.custoJusto).toBe(264.43);
	});

	it("geradora: vdt=+R$73,73, status A_RECEBER, RECEPTORAS_PARA_GERADORA", () => {
		expect(g.valorDeTransferencia).toBe(73.73);
		expect(g.status).toBe("A_RECEBER");
		expect(g.direcao).toBe("RECEPTORAS_PARA_GERADORA");
	});

	it("receptora: vdt=−R$73,73, status A_PAGAR, RECEPTORA_PARA_GERADORA", () => {
		expect(r1.valorDeTransferencia).toBe(-73.73);
		expect(r1.status).toBe("A_PAGAR");
		expect(r1.direcao).toBe("RECEPTORA_PARA_GERADORA");
	});

	it("Σ vdt = 0 (zero-sum)", () => {
		const sum = r.extratoUnidades.reduce((s, u) => s + u.valorDeTransferencia, 0);
		expect(Math.round(sum * 100) / 100).toBe(0);
	});
});
