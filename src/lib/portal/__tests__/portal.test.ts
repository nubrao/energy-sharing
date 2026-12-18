import { describe, it, expect } from "vitest";
import { lerNumero, numeroCampo, dataBR, dataISO, diaSeguinteISO } from "../numero";
import { mensagemErro } from "../erros";
import { montarEntrada, paraGravar } from "../rateioCiclo";
import { calcularRateioCota } from "@/domain/cotaKwh";

describe("lerNumero", () => {
	it.each([
		["1.234,56", 1234.56],
		["1234.56", 1234.56],
		["648,5", 648.5],
		["1.066", 1066],
		["R$ 50,00", 50],
		["0", 0],
		["-12,5", -12.5],
	])("%s → %d", (txt, n) => expect(lerNumero(txt)).toBe(n));
	it("vazio é null e texto é NaN", () => {
		expect(lerNumero("")).toBeNull();
		expect(lerNumero(null)).toBeNull();
		expect(lerNumero("abc")).toBeNaN();
	});
	it("valor lido do PDF volta igual quando passa pelo campo", () => {
		for (const n of [453.125, 0.680076, 1125, 35.97, -74.5]) expect(lerNumero(numeroCampo(n))).toBe(n);
		expect(numeroCampo(0.680076)).toBe("0,680076");
	});
});

describe("datas", () => {
	it("converte e avança dia sem fuso", () => {
		expect(dataBR("2026-11-16")).toBe("16/11/2026");
		expect(dataISO("16/11/2026")).toBe("2026-11-16");
		expect(dataISO("16-11-2026")).toBeNull();
		expect(diaSeguinteISO("2026-12-31")).toBe("2027-01-01");
	});
});

describe("mensagemErro", () => {
	it("usa a frase das regras do portal", () => {
		expect(mensagemErro({ code: "23514", message: "Calcule o rateio antes de fechar o ciclo." })).toBe(
			"Calcule o rateio antes de fechar o ciclo.",
		);
	});
	it("traduz RLS, sobreposição e duplicidade", () => {
		expect(mensagemErro({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/permissão/);
		expect(mensagemErro({ code: "23P01", message: 'conflicting key value violates exclusion constraint "ciclos_sem_sobreposicao"' })).toMatch(/período/);
		expect(mensagemErro({ code: "23505", message: 'duplicate key value violates unique constraint "unidades_grupo_id_numero_uc_key"' })).toMatch(/UC/);
	});
});

const unidades = [
	{ id: "g", apelido: "Casa 1", tipo: "GERADORA" as const, percentual_cota: null, ativa: true },
	{ id: "r", apelido: "Casa 2", tipo: "RECEPTORA" as const, percentual_cota: null, ativa: true },
	{ id: "x", apelido: "Antiga", tipo: "RECEPTORA" as const, percentual_cota: null, ativa: false },
];
const fatura = (unidade_id: string, creditos: number, injecao: number | null = null) => ({
	unidade_id,
	injecao_kwh: injecao,
	creditos_compensados_kwh: creditos,
	tarifa_credito_kwh: 0.8,
	valor_fatura: 50,
	cosip: 10,
	multas_juros: 0,
	credito_saldo_kwh: null as number | null,
});

describe("montarEntrada", () => {
	it("lista o que falta", () => {
		const m = montarEntrada({ geracao_kwh: null, valor_kwh_credito: null, saldo_distribuidora_kwh: null }, unidades, [fatura("g", 100)], []);
		expect(m.ok).toBe(false);
		if (!m.ok) {
			expect(m.faltando).toContain("a geração do ciclo (kWh)");
			expect(m.faltando).toContain("a fatura de Casa 2");
			expect(m.faltando).toContain("a energia injetada na fatura de Casa 1");
			expect(m.faltando.join()).not.toMatch(/Antiga/); // inativa não conta
		}
	});

	it("monta, calcula e converte para gravar (somas fecham)", () => {
		const m = montarEntrada(
			{ geracao_kwh: 1000, valor_kwh_credito: null, saldo_distribuidora_kwh: null },
			unidades,
			[fatura("g", 100, 800), fatura("r", 600)],
			[{ unidade_id: "g", saldo_anterior_kwh: 50 }],
		);
		expect(m.ok).toBe(true);
		if (!m.ok) return;
		expect(m.entrada.valorKwh).toBe(0.8); // veio da fatura da geradora
		expect(m.entrada.unidades.map((u) => u.saldoAnteriorKwh)).toEqual([50, 0]);
		const r = calcularRateioCota(m.entrada);
		const g = paraGravar(r);
		expect(g.resultados).toHaveLength(2);
		const somaAcertos = g.resultados.reduce((s, x) => s + x.transferencia_liquida, 0);
		expect(Math.abs(somaAcertos)).toBeLessThan(0.02);
		expect(g.transferencias.every((t) => t.kwh > 0)).toBe(true);
	});

	it("saldo da distribuidora: valor do ciclo ou soma das faturas", () => {
		const fs = [{ ...fatura("g", 100, 800), credito_saldo_kwh: 0 }, { ...fatura("r", 600), credito_saldo_kwh: 320 }];
		const semValor = montarEntrada({ geracao_kwh: 1000, valor_kwh_credito: null, saldo_distribuidora_kwh: null }, unidades, fs, []);
		expect(semValor.ok && semValor.entrada.saldoDistribuidoraKwh).toBe(320);
		const comValor = montarEntrada({ geracao_kwh: 1000, valor_kwh_credito: null, saldo_distribuidora_kwh: 500 }, unidades, fs, []);
		expect(comValor.ok && comValor.entrada.saldoDistribuidoraKwh).toBe(500);
	});

	it("percentual de cota vai para todas quando alguma tem", () => {
		const comPct = unidades.map((u) => (u.id === "g" ? { ...u, percentual_cota: 60 } : u.id === "r" ? { ...u, percentual_cota: 40 } : u));
		const m = montarEntrada({ geracao_kwh: 1000, valor_kwh_credito: 1, saldo_distribuidora_kwh: null }, comPct, [fatura("g", 0, 800), fatura("r", 0)], []);
		expect(m.ok && m.entrada.unidades.map((u) => u.percentualCota)).toEqual([60, 40]);
	});
});
