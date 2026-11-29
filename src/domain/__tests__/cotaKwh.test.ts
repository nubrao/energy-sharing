import { describe, it, expect } from "vitest";
import { calcularRateioCota, type CotaKwhInput } from "@/domain/cotaKwh";

const VALOR_KWH = 0.680076; // TE 0,345710 + TU compensada 0,334366 (Celesc nov/2026)

/** Ciclo real de nov/2026 (leituras 15/10 → 16/11), números das faturas Celesc. */
const NOVEMBRO: CotaKwhInput = {
	geracaoKwh: 1340,
	injecaoKwh: 1066,
	valorKwh: VALOR_KWH,
	unidades: [
		{ id: "casa03", nome: "Casa 03", tipo: "GERADORA", creditosCompensadosKwh: 176.499, valorFatura: 46.92, cosip: 10.94 },
		{ id: "casa01", nome: "Casa 01", tipo: "RECEPTORA", creditosCompensadosKwh: 343, valorFatura: 73.32, cosip: 19.72 },
	],
};

describe("calcularRateioCota — 50/50 em kWh com saldo", () => {
	it("novembro: ambas abaixo da cota → sem transferência, sobra vai para o saldo de cada casa", () => {
		const r = calcularRateioCota(NOVEMBRO);
		const [g, rec] = r.unidades;

		expect(r.autoconsumoKwh).toBe(274);
		expect(g.cotaKwh).toBe(670);
		expect(rec.cotaKwh).toBe(670);
		expect(g.usoSolarKwh).toBe(450.5); // 274 autoconsumo + 176,499 créditos
		expect(rec.usoSolarKwh).toBe(343);
		expect(g.saldoFinalKwh).toBe(219.5);
		expect(rec.saldoFinalKwh).toBe(327);
		expect(r.transferencias).toHaveLength(0);
		expect(g.transferenciaLiquida).toBe(0);
		expect(g.custoFinal).toBe(46.92);
		expect(rec.custoFinal).toBe(73.32);
		expect(r.sobraMesKwh).toBe(546.5); // ≈ aumento do saldo Celesc (194 → 741 = +547)
	});

	it("verão: receptora usa além da cota + saldo → compra kWh do saldo da geradora", () => {
		const r = calcularRateioCota({
			geracaoKwh: 600,
			injecaoKwh: 500,
			valorKwh: VALOR_KWH,
			unidades: [
				{ id: "g", nome: "Casa 03", tipo: "GERADORA", creditosCompensadosKwh: 150, saldoAnteriorKwh: 219.5 },
				{ id: "r", nome: "Casa 01", tipo: "RECEPTORA", creditosCompensadosKwh: 700, saldoAnteriorKwh: 327 },
			],
		});
		const [g, rec] = r.unidades;
		// cota 300 cada; g usa 100 + 150 = 250 → +50; r usa 700 → −400 + 327 = −73
		expect(r.transferencias).toEqual([
			{ deId: "r", deNome: "Casa 01", paraId: "g", paraNome: "Casa 03", kwh: 73, valor: 49.65 },
		]);
		expect(rec.transferenciaLiquida).toBe(-49.65);
		expect(g.transferenciaLiquida).toBe(49.65);
		expect(rec.saldoFinalKwh).toBe(0);
		expect(g.saldoFinalKwh).toBe(196.5);
	});

	it("geradora usando mais que a cota (autoconsumo alto) paga à receptora", () => {
		const r = calcularRateioCota({
			geracaoKwh: 800,
			injecaoKwh: 300,
			valorKwh: 0.7,
			unidades: [
				{ id: "g", nome: "G", tipo: "GERADORA", creditosCompensadosKwh: 100 },
				{ id: "r", nome: "R", tipo: "RECEPTORA", creditosCompensadosKwh: 200 },
			],
		});
		// cota 400; g usa 500 + 100 = 600 → −200; r usa 200 → +200
		expect(r.transferencias).toEqual([{ deId: "g", deNome: "G", paraId: "r", paraNome: "R", kwh: 200, valor: 140 }]);
		expect(r.unidades[0].saldoFinalKwh).toBe(0);
		expect(r.unidades[1].saldoFinalKwh).toBe(0);
	});

	it("Σ transferências = 0 e saldo total conserva energia (3 unidades)", () => {
		const r = calcularRateioCota({
			geracaoKwh: 900,
			injecaoKwh: 700,
			valorKwh: 0.68,
			unidades: [
				{ id: "g", nome: "G", tipo: "GERADORA", creditosCompensadosKwh: 50, saldoAnteriorKwh: 10 },
				{ id: "a", nome: "A", tipo: "RECEPTORA", creditosCompensadosKwh: 500, saldoAnteriorKwh: 0 },
				{ id: "b", nome: "B", tipo: "RECEPTORA", creditosCompensadosKwh: 100, saldoAnteriorKwh: 40 },
			],
		});
		const soma = r.unidades.reduce((s, u) => s + u.transferenciaLiquida, 0);
		expect(Math.abs(soma)).toBeLessThan(0.011);
		// saldo total = anterior (50) + geração (900) − uso (200 + 50 + 500 + 100 = 850) = 100
		expect(r.saldoTotalKwh).toBeCloseTo(100, 1);
		// A é o único devedor e compra de G e B proporcionalmente aos saldos
		expect(r.transferencias.every((t) => t.deId === "a")).toBe(true);
	});

	it("percentuais personalizados (60/40)", () => {
		const r = calcularRateioCota({
			...NOVEMBRO,
			unidades: NOVEMBRO.unidades.map((u, i) => ({ ...u, percentualCota: i === 0 ? 60 : 40 })),
		});
		expect(r.unidades[0].cotaKwh).toBe(804);
		expect(r.unidades[1].cotaKwh).toBe(536);
	});

	it("rejeita percentuais que não somam 100", () => {
		expect(() =>
			calcularRateioCota({
				...NOVEMBRO,
				unidades: NOVEMBRO.unidades.map((u) => ({ ...u, percentualCota: 40 })),
			})
		).toThrow(/100%/);
	});

	it("erro quando a geração do inversor é menor que a injeção (período errado)", () => {
		expect(() => calcularRateioCota({ ...NOVEMBRO, geracaoKwh: 900 })).toThrow(/menor que a energia injetada/);
	});

	it("exige exatamente uma geradora", () => {
		expect(() =>
			calcularRateioCota({ ...NOVEMBRO, unidades: NOVEMBRO.unidades.map((u) => ({ ...u, tipo: "RECEPTORA" as const })) })
		).toThrow(/exatamente 1 unidade geradora/);
	});

	it("avisa quando o uso excede geração + saldos (saldo anterior não lançado)", () => {
		const r = calcularRateioCota({
			geracaoKwh: 400,
			injecaoKwh: 350,
			valorKwh: 0.68,
			unidades: [
				{ id: "g", nome: "G", tipo: "GERADORA", creditosCompensadosKwh: 0 },
				{ id: "r", nome: "R", tipo: "RECEPTORA", creditosCompensadosKwh: 700 },
			],
		});
		expect(r.warnings.some((w) => w.includes("saldo anterior"))).toBe(true);
		// compra tudo o que G tem (200 − 50 = 150), o resto fica negativo
		expect(r.transferencias[0].kwh).toBe(150);
		expect(r.unidades[1].saldoFinalKwh).toBe(-350);
	});

	it("confere com o saldo da distribuidora quando informado", () => {
		const ok = calcularRateioCota({
			...NOVEMBRO,
			saldoDistribuidoraKwh: 741,
			unidades: NOVEMBRO.unidades.map((u) => ({ ...u, saldoAnteriorKwh: 97 })),
		});
		expect(ok.saldoTotalKwh).toBe(740.5);
		expect(ok.warnings).toHaveLength(0);

		const diverge = calcularRateioCota({ ...NOVEMBRO, saldoDistribuidoraKwh: 741 });
		expect(diverge.warnings.some((w) => w.includes("saldo de créditos da distribuidora"))).toBe(true);
	});
});
