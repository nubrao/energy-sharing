import { describe, it, expect } from "vitest";
import { extractCosip, extractCreditosGD, extractMultasJuros, extractSaldoCreditos } from "../parseEnergyBill";

// Trechos no formato do pdf-parse (colunas grudadas), com valores inventados.

describe("extractCosip", () => {
	it("lê com preço unitário de 6 casas", () => {
		expect(extractCosip("(GY) COSIP Municipal\n0,0000,00000014,040,000,000,000,000,000000")).toBe(14.04);
	});

	it("lê com preço unitário de 5 casas (não confunde com 0,000001)", () => {
		expect(extractCosip("(GY) COSIP Municipal\n0,0000,0000012,340,000,000,000,000,00000")).toBe(12.34);
	});
});

describe("extractMultasJuros", () => {
	it("soma correção, juros e multa do layout 2026", () => {
		const texto = [
			"(95) Correção Monet",
			"0,0000,0000001,500,000,000,000,000,000000",
			"(EB) Juros  07/2026",
			"0,0000,0000000,250,000,000,000,000,000000",
			"(EG) Multa  07/2026",
			"0,0000,000003,000,000,000,000,000,00000",
			"(GY) COSIP Municipal",
			"0,0000,00000014,040,000,000,000,000,000000",
		].join("\n");
		expect(extractMultasJuros(texto)).toBe(4.75);
	});

	it("não conta a legenda dos códigos", () => {
		expect(extractMultasJuros("(EB) Juros de Mora | (EG) Multa | (GY) COSIP Municipal\nTexto qualquer")).toBeUndefined();
	});
});

describe("extractCreditosGD — layout até jun/2026", () => {
	it("soma as faixas TE e usa a tarifa sem impostos da última coluna", () => {
		const texto = [
			"(12) En Injetad TE",
			"KWH150,000-0,400000-60,00-1,60-60,0012,00-7,200,300000",
			"(12) En Injetad TE",
			"KWH50,000-0,420000-21,00-1,03-21,0017,00-3,570,300000",
			"(13) En Injetad TUSD",
			"KWH200,000-0,410000-82,00-3,060,000,000,000,350000",
		].join("\n");
		expect(extractCreditosGD(texto)).toEqual({ kwh: 200, tarifa: 0.65 });
	});

	it("o layout novo continua com prioridade", () => {
		const texto = "(12) EI mUC Me TE G2\nKWH100,0000,300000-30,00\n(13) EI mUC Me TU G2\nKWH100,0000,350000-35,00";
		expect(extractCreditosGD(texto)).toEqual({ kwh: 100, tarifa: 0.65 });
	});
});

describe("extractSaldoCreditos — arredondamento da Celesc", () => {
	const tabela = (atu: string, ant: string, rec: string, uti: string) =>
		`Excedente de energia recebido\n${rec}\nSaldo de créditos Anterior\n${ant}\nCréditos utilizados\n${uti}\nSaldo de créditos atualizados\n${atu}\n`;

	it("aceita 1 kWh de diferença quando não há conta exata (60 + 400 − 300 = 160, impresso 159)", () => {
		expect(extractSaldoCreditos(tabela("15930", "60", "400250", "300210"))).toEqual({
			saldoCreditosKwh: 159,
			saldoCreditosAnteriorKwh: 60,
		});
	});

	it("prefere a conta exata à aproximada", () => {
		expect(extractSaldoCreditos(tabela("16030", "60", "400250", "300210")).saldoCreditosKwh).toBe(160);
	});
});
