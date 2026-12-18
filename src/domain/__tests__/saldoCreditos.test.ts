import { describe, it, expect } from "vitest";
import { extractSaldoCreditos, parseEnergyBill } from "../parseEnergyBill";

// Tabela de histórico da Celesc como sai do pdf-parse: meses grudados, mês da fatura primeiro.
// Números inventados: 120 anterior + 500 recebido − 300 utilizados = 320 atualizado.
const tabela = (atu: string, ant: string, rec: string, uti: string) => `
Excedente de energia recebido
${rec}
Saldo de créditos Anterior
${ant}
Créditos utilizados
${uti}
Saldo de créditos atualizados
${atu}
Maiores informações`;

describe("extractSaldoCreditos", () => {
	it("lê o mês da fatura conferindo a conta", () => {
		expect(extractSaldoCreditos(tabela("320", "120", "500410388", "300287266"))).toEqual({
			saldoCreditosKwh: 320,
			saldoCreditosAnteriorKwh: 120,
		});
	});

	it("prefere a leitura que usa mais dígitos (evita 32 = 12 + 50 − 30)", () => {
		expect(extractSaldoCreditos(tabela("32019", "12045", "500410388", "300287266")).saldoCreditosKwh).toBe(320);
	});

	it("usa os créditos compensados já lidos para desempatar", () => {
		expect(extractSaldoCreditos(tabela("320", "120", "500410388", "300287266"), 300).saldoCreditosKwh).toBe(320);
	});

	it("linha toda zerada vira saldo zero", () => {
		expect(extractSaldoCreditos(tabela("000000000", "000000000", "000000000", "000000000"))).toEqual({
			saldoCreditosKwh: 0,
			saldoCreditosAnteriorKwh: 0,
		});
	});

	it("não chuta quando a conta não fecha ou falta linha", () => {
		expect(extractSaldoCreditos(tabela("999", "120", "500", "300"))).toEqual({});
		expect(extractSaldoCreditos("Saldo de créditos atualizados\n320")).toEqual({});
	});

	describe("conta completa da Celesc (o valor impresso é a fonte de verdade)", () => {
		// Tabelas como o pdf-parse extrai de faturas reais da Celesc (só os números do histórico).
		const historico = (linhas: Record<string, string>) =>
			Object.entries(linhas)
				.map(([rotulo, valor]) => `${rotulo}\n${valor}`)
				.join("\n") + "\nMaiores informações,";

		it("geradora: injetada − distribuído − utilizados (830 − 488 − 342 = 0)", () => {
			const texto = historico({
				"Energia Injetada": "8301066692\n585\n408347421648838\n590",
				"Energia Injetada utilizada": "0176226\n251354\n347199247336393",
				"Excedente de energia distribuído": "488890466334\n54\n0222401\n502\n197",
				"Excedente de energia recebido": "0000000000",
				"Saldo de créditos Anterior": "0000000000",
				"Créditos utilizados": "342000000000",
				"Saldo de créditos atualizado": "0000000000",
			});
			expect(extractSaldoCreditos(texto, 342)).toEqual({ saldoCreditosKwh: 0, saldoCreditosAnteriorKwh: 0 });
		});

		it("receptora com o recebido também lançado como injetada (741 + 488 + 488 − 453 = 1264)", () => {
			const texto = historico({
				"Energia Injetada": "4880033400000197",
				"Energia Injetada utilizada": "0000000000",
				"Excedente de energia distribuído": "0000000000",
				"Excedente de energia recebido": "488890466334\n54\n0222401\n502\n197",
				"Saldo de créditos Anterior": "741\n194\n56\n00\n65\n10000",
				"Créditos utilizados": "453\n343327278\n5465\n167391\n502\n197",
				"Saldo de créditos atualizados": "1264\n741\n19439000\n65\n100197",
			});
			expect(extractSaldoCreditos(texto, 453)).toEqual({ saldoCreditosKwh: 1264, saldoCreditosAnteriorKwh: 741 });
		});
	});

	it("aparece no resultado do parseEnergyBill", () => {
		const bill = parseEnergyBill("Consumo 100 kWh\n" + tabela("320", "120", "500410388", "300287266"));
		expect(bill.saldoCreditosKwh).toBe(320);
	});
});
