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

	it("aparece no resultado do parseEnergyBill", () => {
		const bill = parseEnergyBill("Consumo 100 kWh\n" + tabela("320", "120", "500410388", "300287266"));
		expect(bill.saldoCreditosKwh).toBe(320);
	});
});
