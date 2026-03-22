import { describe, it, expect } from "vitest";
import { calcularRateio } from "../rateio";

describe("calcularRateio", () => {
	it("erro: menos de 2 unidades", () => {
		expect(() =>
			calcularRateio({
				energiageradaKwh: 100,
				units: [{ id: "1", name: "A", consumoKwh: 100, valorCobrado: 50 }],
			})
		).toThrow("Pelo menos 2 unidades");
	});

	it("erro: consumo total zero", () => {
		expect(() =>
			calcularRateio({
				energiageradaKwh: 100,
				units: [
					{ id: "1", name: "A", consumoKwh: 0, valorCobrado: 0 },
					{ id: "2", name: "B", consumoKwh: 0, valorCobrado: 0 },
				],
			})
		).toThrow("Consumo total não pode ser zero");
	});

	it("erro: consumo negativo", () => {
		expect(() =>
			calcularRateio({
				energiageradaKwh: 100,
				units: [
					{ id: "1", name: "A", consumoKwh: -10, valorCobrado: 50 },
					{ id: "2", name: "B", consumoKwh: 100, valorCobrado: 80 },
				],
			})
		).toThrow("Consumo inválido");
	});

	it("erro: energiageradaKwh ausente (zero)", () => {
		expect(() =>
			calcularRateio({
				energiageradaKwh: 0,
				units: [
					{ id: "1", name: "A", consumoKwh: 300, valorCobrado: 0 },
					{ id: "2", name: "B", consumoKwh: 300, valorCobrado: 0 },
				],
			})
		).toThrow("Energia gerada total");
	});

	it("custoJusto é independente do valorCobrado; compensacao é o ajuste", () => {
		// energiaRede = 600-500=100, custoKwh=50/100=0.5
		// cota=250; A: excedente=200 → custoJusto=100; B: excedente=-100 → custoJusto=-50
		const result = calcularRateio({
			energiageradaKwh: 500,
			custoTotalEnergia: 50,
			units: [
				{ id: "1", name: "A", consumoKwh: 450, valorCobrado: 0 },
				{ id: "2", name: "B", consumoKwh: 150, valorCobrado: 0 },
			],
		});

		expect(result.results[0].custoJusto).toBeCloseTo(100, 1);
		expect(result.results[1].custoJusto).toBeCloseTo(-50, 1);
		// com valorCobrado=0, compensacao === custoJusto
		expect(result.results[0].compensacao).toBeCloseTo(100, 1);
		expect(result.results[1].compensacao).toBeCloseTo(-50, 1);
	});

	it("invariante: soma(compensacao) === 0 quando valorCobrado reflete faturas reais", () => {
		// totalCusto = 80+120 = 200; energiaRede = 600-400 = 200; custoKwh = 1.00
		// cota = 200; excedente_A = +100 → custoJusto = 100; compensacao = 100-80 = +20
		// excedente_B = +100 → custoJusto = 100; compensacao = 100-120 = -20 → soma = 0
		const result = calcularRateio({
			energiageradaKwh: 400,
			units: [
				{ id: "1", name: "A", consumoKwh: 300, valorCobrado: 80 },
				{ id: "2", name: "B", consumoKwh: 300, valorCobrado: 120 },
			],
		});

		const sum = result.results.reduce((s, r) => s + r.compensacao, 0);
		expect(Math.abs(sum)).toBeLessThanOrEqual(0.01);
		expect(result.results[0].compensacao).toBeCloseTo(20, 1);  // deve pagar
		expect(result.results[1].compensacao).toBeCloseTo(-20, 1); // deve receber
	});

	it("edge case: energiaGerada >= consumoTotal → custoKwh = 0 e compensacoes = 0", () => {
		const result = calcularRateio({
			energiageradaKwh: 700,
			custoTotalEnergia: 0,
			units: [
				{ id: "1", name: "A", consumoKwh: 350, valorCobrado: 0 },
				{ id: "2", name: "B", consumoKwh: 250, valorCobrado: 0 },
			],
		});

		expect(result.custoKwh).toBe(0);
		result.results.forEach((r) => expect(r.compensacao).toBe(0));
	});

	it("invariante com 3 unidades e consumoTotal === energiaGerada", () => {
		const result = calcularRateio({
			energiageradaKwh: 900,
			custoTotalEnergia: 0,
			units: [
				{ id: "1", name: "A", consumoKwh: 400, valorCobrado: 0 },
				{ id: "2", name: "B", consumoKwh: 300, valorCobrado: 0 },
				{ id: "3", name: "C", consumoKwh: 200, valorCobrado: 0 },
			],
		});

		const cota = 900 / 3; // 300
		expect(result.results[0].cota).toBe(cota);
		expect(result.results[0].excedente).toBe(100);  // 400 - 300
		expect(result.results[1].excedente).toBe(0);    // 300 - 300
		expect(result.results[2].excedente).toBe(-100); // 200 - 300

		const sum = result.results.reduce((s, r) => s + r.compensacao, 0);
		expect(Math.abs(sum)).toBeLessThanOrEqual(0.01);
	});

	it("cotas iguais entre todas unidades", () => {
		const result = calcularRateio({
			energiageradaKwh: 600,
			custoTotalEnergia: 300,
			units: [
				{ id: "1", name: "A", consumoKwh: 350, valorCobrado: 0 },
				{ id: "2", name: "B", consumoKwh: 250, valorCobrado: 0 },
			],
		});

		const cotas = result.results.map((r) => r.cota);
		expect(cotas[0]).toBe(cotas[1]);
	});

	it("custoTotal via soma de valorCobrado quando não informado globalmente", () => {
		const result = calcularRateio({
			energiageradaKwh: 600,
			units: [
				{ id: "1", name: "A", consumoKwh: 350, valorCobrado: 200 },
				{ id: "2", name: "B", consumoKwh: 250, valorCobrado: 160 },
			],
		});

		expect(result.totalCusto).toBe(360); // 200 + 160
	});

	it("invariante com 7 unidades (stress test de arredondamento)", () => {
		const units = Array.from({ length: 7 }, (_, i) => ({
			id: String(i + 1),
			name: `U${i + 1}`,
			consumoKwh: 100 + i * 37,
			valorCobrado: 0,
		}));

		const totalConsumo = units.reduce((s, u) => s + u.consumoKwh, 0);
		const result = calcularRateio({ energiageradaKwh: totalConsumo * 0.7, custoTotalEnergia: 500, units });
		const sum = result.results.reduce((s, r) => s + r.compensacao, 0);
		expect(Math.abs(sum - result.totalCusto)).toBeLessThanOrEqual(0.01);
	});

	it("erro: custoTotal <= 0 quando há consumo da rede", () => {
		expect(() =>
			calcularRateio({
				energiageradaKwh: 200,
				custoTotalEnergia: 0,
				units: [
					{ id: "1", name: "A", consumoKwh: 300, valorCobrado: 0 },
					{ id: "2", name: "B", consumoKwh: 300, valorCobrado: 0 },
				],
			})
		).toThrow("Custo total de energia deve ser maior que zero");
	});

	it("sem erro quando custoTotal = 0 e toda energia é solar (energiaRede <= 0)", () => {
		// energiaRede = 600 - 700 = -100 ≤ 0 → custoKwh = 0, não lança erro
		const result = calcularRateio({
			energiageradaKwh: 700,
			custoTotalEnergia: 0,
			units: [
				{ id: "1", name: "A", consumoKwh: 300, valorCobrado: 0 },
				{ id: "2", name: "B", consumoKwh: 300, valorCobrado: 0 },
			],
		});
		expect(result.custoKwh).toBe(0);
		expect(result.warnings).toEqual([]);
	});

	it("warning: custoKwh abaixo de R$ 0,20/kWh", () => {
		// energiaRede = 600-500=100, custoKwh = 5/100 = 0.05 → abaixo de 0.20
		const result = calcularRateio({
			energiageradaKwh: 500,
			custoTotalEnergia: 5,
			units: [
				{ id: "1", name: "A", consumoKwh: 350, valorCobrado: 0 },
				{ id: "2", name: "B", consumoKwh: 250, valorCobrado: 0 },
			],
		});
		expect(result.warnings.length).toBeGreaterThan(0);
		expect(result.warnings[0]).toMatch(/fora do intervalo esperado/i);
	});

	it("warning: custoKwh acima de R$ 2,00/kWh", () => {
		// energiaRede = 600-500=100, custoKwh = 300/100 = 3.00 → acima de 2.00
		const result = calcularRateio({
			energiageradaKwh: 500,
			custoTotalEnergia: 300,
			units: [
				{ id: "1", name: "A", consumoKwh: 350, valorCobrado: 0 },
				{ id: "2", name: "B", consumoKwh: 250, valorCobrado: 0 },
			],
		});
		expect(result.warnings.length).toBeGreaterThan(0);
		expect(result.warnings[0]).toMatch(/fora do intervalo esperado/i);
	});

	it("sem warnings em condições normais", () => {
		const result = calcularRateio({
			energiageradaKwh: 400,
			units: [
				{ id: "1", name: "A", consumoKwh: 300, valorCobrado: 80 },
				{ id: "2", name: "B", consumoKwh: 300, valorCobrado: 120 },
			],
		});
		// custoKwh = 200/200 = 1.0, dentro do intervalo
		expect(result.warnings).toEqual([]);
	});
});

