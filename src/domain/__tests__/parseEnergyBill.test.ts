import { describe, it, expect } from "vitest";
import { parseEnergyBill, extractTariff, extractCosip, extractMultasJuros } from "../parseEnergyBill";

// Helpers para montar textos de fatura simulados
function makeBill(parts: string[]): string {
	return parts.join("\n");
}

describe("parseEnergyBill", () => {
	it("extrai consumo no formato 'Consumo kWh 350'", () => {
		const text = makeBill(["Consumo kWh 350", "Valor Energia R$ 210,00"]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(350);
	});

	it("extrai consumo com vírgula decimal 'Consumo kWh 1.234,56'", () => {
		const text = makeBill(["Consumo kWh 1.234,56"]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBeCloseTo(1234.56, 1);
	});

	it("extrai consumo no formato 'Energia Elétrica kWh 420'", () => {
		const text = makeBill(["Energia Elétrica kWh 420"]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(420);
	});

	it("extrai consumo ativo: 'Consumo Ativo kWh 280'", () => {
		const text = makeBill(["Consumo Ativo kWh 280"]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(280);
	});

	it("extrai valorEnergia no formato 'TE + TUSD R$ 185,40'", () => {
		const text = makeBill(["TE + TUSD R$ 185,40"]);
		const result = parseEnergyBill(text);
		expect(result.valorEnergia).toBeCloseTo(185.4, 2);
	});

	it("extrai valorEnergia no formato 'Total Energia Elétrica 320,00'", () => {
		const text = makeBill(["Total Energia Elétrica 320,00"]);
		const result = parseEnergyBill(text);
		expect(result.valorEnergia).toBeCloseTo(320, 2);
	});

	it("extrai energiaGerada: 'Energia Gerada kWh 600'", () => {
		const text = makeBill(["Energia Gerada kWh 600"]);
		const result = parseEnergyBill(text);
		expect(result.energiaGerada).toBe(600);
	});

	it("extrai energiaGerada: 'Geração Própria 480 kWh'", () => {
		const text = makeBill(["Geração Própria 480 kWh"]);
		const result = parseEnergyBill(text);
		expect(result.energiaGerada).toBe(480);
	});

	it("extrai energiaInjetada: 'Energia Injetada kWh 530'", () => {
		const text = makeBill(["Energia Injetada kWh 530"]);
		const result = parseEnergyBill(text);
		expect(result.energiaInjetada).toBe(530);
	});

	it("extrai energiaInjetada: 'Crédito de energia 510 kWh'", () => {
		const text = makeBill(["Crédito de energia 510 kWh"]);
		const result = parseEnergyBill(text);
		expect(result.energiaInjetada).toBe(510);
	});

	it("retorna undefined para campos não encontrados", () => {
		const result = parseEnergyBill("Fatura sem dados relevantes");
		expect(result.consumoKwh).toBeUndefined();
		expect(result.valorEnergia).toBeUndefined();
		expect(result.energiaGerada).toBeUndefined();
		expect(result.energiaInjetada).toBeUndefined();
	});

	it("confiança = 0 se nenhum campo encontrado", () => {
		const result = parseEnergyBill("texto irrelevante");
		expect(result.confidence).toBe(0);
	});

	it("confiança = 0.25 se apenas consumo encontrado", () => {
		const result = parseEnergyBill("Consumo kWh 300");
		expect(result.confidence).toBe(0.25);
	});

	it("confiança = 1.0 se todos os campos encontrados", () => {
		const text = makeBill([
			"Consumo kWh 350",
			"TE + TUSD R$ 200,00",
			"Energia Gerada kWh 500",
			"Energia Injetada kWh 480",
		]);
		const result = parseEnergyBill(text);
		expect(result.confidence).toBe(1);
	});

	it("parsing é case-insensitive", () => {
		const text = makeBill([
			"CONSUMO KWH 400",
			"te + tusd r$ 160,00",
		]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(400);
		expect(result.valorEnergia).toBeCloseTo(160, 2);
	});

	it("fatura realista simulada — extrai todos os campos principais", () => {
		const text = makeBill([
			"CEMIG DISTRIBUIÇÃO S.A.",
			"",
			"HISTÓRICO DE CONSUMO",
			"Consumo Ativo      kWh  350",
			"",
			"COMPOSIÇÃO DA TARIFA",
			"TE + TUSD             R$  210,50",
			"COSIP                     12,00",
			"",
			"GERAÇÃO DISTRIBUÍDA",
			"Energia Gerada        kWh  600",
			"Energia Injetada      kWh  480",
		]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(350);
		expect(result.valorEnergia).toBeCloseTo(210.5, 2);
		expect(result.energiaGerada).toBe(600);
		expect(result.energiaInjetada).toBe(480);
		expect(result.confidence).toBe(1);
	});

	it("CELESC — extrai consumo da linha de medição 'Energia Único'", () => {
		const text =
			"654321 \tEnergia \tÚnico \t2.708 \t3.298 \t1,00000 \t0,00 \t590";
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(590);
	});

	it("CELESC — extrai valorEnergia do primeiro SUBTOTAL", () => {
		const text = makeBill([
			"(0D) Consumo TE \tKWH 150,000 \t0,373933 \t56,09",
			"(0D) Consumo TE \tKWH 440,000 \t0,396432 \t174,43",
			"(0R) Energia Injet. TE \tKWH 150,000 \t-0,373933 \t-56,09",
			"SUBTOTAL \t348,16",
			"(C0) COSIP Municipal \t32,94",
			"SUBTOTAL \t54,17",
		]);
		const result = parseEnergyBill(text);
		expect(result.valorEnergia).toBeCloseTo(348.16, 2);
	});

	it("CELESC — extrai valorEnergia da linha TOTAL quando presente (tem prioridade sobre SUBTOTAL)", () => {
		// Fatura completa: SUBTOTAL de energia + COSIP + TOTAL geral
		// Engine espera valorFatura = TOTAL (inclui COSIP, multas) para subtrair cosip/multasJuros
		const text = makeBill([
			"(0D) Consumo TE \tKWH 150,000 \t0,373933 \t56,09",
			"SUBTOTAL \t348,16",
			"(C0) COSIP Municipal \t32,94",
			"SUBTOTAL \t54,17",
			"TOTAL \t81,96",
		]);
		const result = parseEnergyBill(text);
		expect(result.valorEnergia).toBeCloseTo(81.96, 2);
	});

	it("CELESC — 'Energia Inj. TUSD KWH' sozinho não determina energiaInjetada (parcela, não total)", () => {
		// (0S) representa a parcela do crédito da geradora, não o total injetado na rede.
		// Sem linha de medidor ou tabela de rateio, não é possível determinar o total.
		const text = "(0S) Energia Inj. TUSD \tKWH 197,000 \t-0,381980 \t-75,25";
		const result = parseEnergyBill(text);
		expect(result.energiaInjetada).toBeUndefined();
	});

	it("CELESC — prioriza leitura do medidor sobre tarifa para energiaInjetada", () => {
		const text = makeBill([
			"(0S) Energia Inj. TUSD \tKWH 393,000 \t-0,381985 \t-150,12",
			"12345678 \tEnergia injetada \tÚnico \t0 \t590 \t1,00000 \t0,00 \t590",
		]);
		const result = parseEnergyBill(text);
		expect(result.energiaInjetada).toBe(590);
	});

	it("CELESC — soma múltiplos medidores de consumo 'Energia Único'", () => {
		const text = makeBill([
			"12345678 \tEnergia \tÚnico \t0 \t210 \t1,00000 \t0,00 \t210",
			"12345678 \tEnergia injetada \tÚnico \t0 \t590 \t1,00000 \t0,00 \t590",
			"5092760 \tEnergia \tÚnico \t14.087 \t14.300 \t1,00000 \t0,00 \t213",
		]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(423);           // 210 + 213, ignora injetada
		expect(result.energiaInjetada).toBe(590);      // leitura do medidor
	});

	it("CELESC — fatura completa com confiança 0.75", () => {
		const text = makeBill([
			"RESIDENCIAL - B1 Residencial",
			"(0D) Consumo TE \tKWH 150,000 \t0,373933 \t56,09",
			"(0D) Consumo TE \tKWH 440,000 \t0,396432 \t174,43",
			"(0E) Consumo TUSD \tKWH 150,000 \t0,434067 \t65,11",
			"(0E) Consumo TUSD \tKWH 440,000 \t0,460250 \t202,51",
			"(0R) Energia Injet. TE \tKWH 150,000 \t-0,373933 \t-56,09",
			"(0R) Energia Injet. TE \tKWH 47,000 \t-0,396596 \t-18,64",
			"(0S) Energia Inj. TUSD \tKWH 197,000 \t-0,381980 \t-75,25",
			"SUBTOTAL \t348,16",
			"654321 \tEnergia \tÚnico \t2.708 \t3.298 \t1,00000 \t0,00 \t590",
			"Injeção no Período Atual 197",
		]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(590);          // único medidor de consumo
		expect(result.valorEnergia).toBeCloseTo(348.16, 2);
		expect(result.energiaInjetada).toBe(197);     // tabela de rateio — total injetado na rede
		expect(result.energiaGerada).toBeUndefined();
		expect(result.confidence).toBe(0.75);
	});

	it("CELESC — fatura com múltiplos medidores e leitura injetada", () => {
		const text = makeBill([
			"RESIDENCIAL - B1 Residencial",
			"(0D) Consumo TE \tKWH 150,000 \t0,373933 \t56,09",
			"(0D) Consumo TE \tKWH 273,000 \t0,396447 \t108,23",
			"(0S) Energia Inj. TUSD \tKWH 393,000 \t-0,381985 \t-150,12",
			"SUBTOTAL \t52,54",
			"12345678 \tEnergia \tÚnico \t0 \t210 \t1,00000 \t0,00 \t210",
			"12345678 \tEnergia injetada \tÚnico \t0 \t590 \t1,00000 \t0,00 \t590",
			"5092760 \tEnergia \tÚnico \t14.087 \t14.300 \t1,00000 \t0,00 \t213",
		]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(423);          // 210 + 213 (soma dos medidores)
		expect(result.valorEnergia).toBeCloseTo(52.54, 2);
		expect(result.energiaInjetada).toBe(590);     // medidor tem prioridade sobre tarifa
		expect(result.energiaGerada).toBeUndefined();
		expect(result.confidence).toBe(0.75);
	});

	it("CELESC — colunas concatenadas (formato real do pdf-parse)", () => {
		// Simula o texto extraído pelo pdf-parse onde os espaços entre colunas são perdidos.
		// Faturas de geração distribuída Celesc sempre incluem a tabela de rateio ao final,
		// que é a fonte mais confiável para "Injeção no Período Atual".
		const text = makeBill([
			"RESIDENCIAL - RESIDENCIAL - B1 Residencial - MONOFÁSICO",
			"(0D) Consumo TE",
			"KWH150,0000,37393356,091,0756,0912,006,730,321930",
			"(0D) Consumo TE",
			"KWH273,0000,396447108,231,94108,2317,0018,400,321930",
			"(0S) Energia Inj. TUSD",
			"KWH393,000-0,381985-150,12-3,240,000,000,000,373750",
			"SUBTOTAL52,54",
			"12345678Energia",
			"Único",
			"02101,000000,00210",
			"12345678Energia injetada",
			"Único",
			"05901,000000,00590",
			"Injeção no Período Atual 590",
		]);
		const result = parseEnergyBill(text);
		expect(result.consumoKwh).toBe(423);          // 150 + 273 via (0D)
		expect(result.valorEnergia).toBeCloseTo(52.54, 2); // SUBTOTAL sem espaço
		expect(result.energiaInjetada).toBe(590);     // tabela de rateio — total injetado, não a parcela (0S)
		expect(result.tipoUnidade).toBe("geradora");
		expect(result.confidence).toBe(0.75);
	});

	// ---------------------------------------------------------------------------
	// documentoValido
	// ---------------------------------------------------------------------------

	it("documentoValido: true quando texto contém kWh", () => {
		const result = parseEnergyBill("Consumo kWh 350");
		expect(result.documentoValido).toBe(true);
	});

	it("documentoValido: true quando texto contém Consumo (sem kWh)", () => {
		const result = parseEnergyBill("Consumo: 350 unidades");
		expect(result.documentoValido).toBe(true);
	});

	it("documentoValido: false quando texto não contém kWh nem Consumo", () => {
		const result = parseEnergyBill("Contrato 123456 vencimento 01/01/2025");
		expect(result.documentoValido).toBe(false);
		expect(result.confidence).toBe(0);
	});

	// ---------------------------------------------------------------------------
	// tipoUnidade
	// ---------------------------------------------------------------------------

	it("tipoUnidade: geradora quando texto contém Energia Gerada", () => {
		const text = makeBill(["Consumo kWh 350", "Energia Gerada kWh 600"]);
		const result = parseEnergyBill(text);
		expect(result.tipoUnidade).toBe("geradora");
	});

	it("tipoUnidade: geradora quando texto contém Geração Própria", () => {
		const text = makeBill(["Consumo kWh 350", "Geração Própria 480 kWh"]);
		const result = parseEnergyBill(text);
		expect(result.tipoUnidade).toBe("geradora");
	});

	it("tipoUnidade: geradora via medidor CELESC 'Energia injetada Único'", () => {
		const text = makeBill([
			"12345678 \tEnergia \tÚnico \t0 \t210 \t1,00000 \t0,00 \t210",
			"12345678 \tEnergia injetada \tÚnico \t0 \t590 \t1,00000 \t0,00 \t590",
		]);
		const result = parseEnergyBill(text);
		expect(result.tipoUnidade).toBe("geradora");
	});

	it("extrai energiaInjetada da tabela de rateio CELESC 'Injeção no Período Atual'", () => {
		// Reproduz o cenário real: sem linhas 0R/0S para o total, mas com a tabela de rateio
		const text = makeBill([
			"Energia Único 0,000 393,000 1,000000 0,000000 393,000",
			"Energia injetada Único 0,000 590,000 1,000000 0,000000 590,000",
			"(0S) Energia Inj. TUSD KWH 393,000 -0,381980 -150,23",
			"Injeção no Período Atual 590",
		]);
		const result = parseEnergyBill(text);
		expect(result.energiaInjetada).toBe(590);
	});

	it("não captura colunas concatenadas da tabela histórica como energiaInjetada", () => {
		// Fatura de maio/2026: pdf-parse colapsa 3 colunas → "648838\n590"
		// O medidor concatenado deve ser usado como fonte primária (648), não a tabela histórica.
		const text = [
			"12345678Energia injetada",
			"Único",
			"1.4282.0761,000000,00648",
			"Injeção no Período Atual",
			"648838",
			"590",
		].join("\n");
		const result = parseEnergyBill(text);
		// Deve retornar 648 (do medidor), nunca 648838
		expect(result.energiaInjetada).toBe(648);
	});

	it("extrai energiaInjetada da linha de medição CELESC com colunas concatenadas (abril)", () => {
		// Formato real: "Energia injetada\nÚnico\n{anterior}{atual}1,000000,00{total}"
		// Abril/2026: anterior=590, atual=1.428, total=838
		const text = [
			"12345678Energia injetada",
			"Único",
			"5901.4281,000000,00838",
		].join("\n");
		const result = parseEnergyBill(text);
		expect(result.energiaInjetada).toBe(838);
	});

	it("não captura 'Energia Inj. TUSD' como energiaInjetada (é crédito parcial, não total)", () => {
		// 393 é a parcela de crédito da geradora, não o total de 590 injetado
		const text = makeBill([
			"(0S) Energia Inj. TUSD KWH 393,000 -0,381980 -150,23",
			"Consumo kWh 210",
		]);
		const result = parseEnergyBill(text);
		expect(result.energiaInjetada).toBeUndefined();
	});

	it("tipoUnidade: receptora quando texto só tem tarifa de compensação (sem produção)", () => {
		// Apenas linha de tarifa (0R)/(0S) de receptora — não indica geração própria
		const text = makeBill([
			"Consumo kWh 250",
			"(0R) Energia Injet. TE \tKWH 150,000 \t-0,373933 \t-56,09",
			"(0S) Energia Inj. TUSD \tKWH 197,000 \t-0,381980 \t-75,25",
			"SUBTOTAL \t120,00",
		]);
		const result = parseEnergyBill(text);
		expect(result.tipoUnidade).toBe("receptora");
	});

	it("tipoUnidade: receptora quando texto não indica geração", () => {
		const result = parseEnergyBill("Consumo kWh 300 TE + TUSD R$ 180,00");
		expect(result.tipoUnidade).toBe("receptora");
	});
});

describe("extractTariff", () => {
	it("soma preços unitários TE + TUSD da primeira faixa", () => {
		const text =
			"(0D) Consumo TE KWH 150,000 0,396432 59,46\n" +
			"(0E) Consumo TUSD KWH 150,000 0,460250 69,04";
		expect(extractTariff(text)).toBeCloseTo(0.856682, 4);
	});

	it("captura tarifa com colunas concatenadas no texto extraído do PDF", () => {
		const text =
			"(0D) Consumo TE KWH150,0000,37393356,09\n" +
			"(0E) Consumo TUSD KWH150,0000,43406765,11";
		expect(extractTariff(text)).toBeCloseTo(0.808, 3);
	});

	it("retorna undefined quando não há linhas 0D/0E", () => {
		expect(extractTariff("Consumo kWh 350")).toBeUndefined();
	});

	it("usa média das faixas TE e TUSD quando há múltiplas faixas", () => {
		// avgTE = (0,4 + 0,44) / 2 = 0,42
		// avgTUSD = (0,46 + 0,50) / 2 = 0,48
		// resultado = 0,42 + 0,48 = 0,90
		const text =
			"(0D) Consumo TE KWH 100,000 0,400000 40,00\n" +
			"(0D) Consumo TE KWH 200,000 0,440000 88,00\n" +
			"(0E) Consumo TUSD KWH 100,000 0,460000 46,00\n" +
			"(0E) Consumo TUSD KWH 200,000 0,500000 100,00";
		const result = extractTariff(text);
		expect(result).not.toBeUndefined();
		expect(result!).toBeCloseTo(0.90, 4);
	});

	it("retorna undefined quando só TE é encontrado (sem TUSD)", () => {
		const text = "(0D)  CONSUMO  TE  KWH  500,000  0,396432  198,22";
		const result = extractTariff(text);
		expect(result).toBeUndefined();
	});
});

describe("extractCosip", () => {
	it("formato Celesc (C0) com valores em linhas separadas", () => {
		const text = "(C0) COSIP Municipal\n0,000\n0,000000\n32,94\n0,00\n0,00";
		expect(extractCosip(text)).toBeCloseTo(32.94, 2);
	});

	it("formato Celesc (C0) com colunas concatenadas (sem espaços)", () => {
		// Formato real do pdf-parse: qty(3dec)+price(6dec)+valor(2dec) colados
		const text = "(C0) COSIP Municipal\n0,0000,00000032,940,000,000,000,000,000000";
		expect(extractCosip(text)).toBeCloseTo(32.94, 2);
	});

	it("formato inline (C0) em uma única linha", () => {
		const text = "(C0) COSIP Municipal 0,000 0,000000 12,50 0,00";
		expect(extractCosip(text)).toBeCloseTo(12.5, 2);
	});

	it("retorna 0 quando COSIP existe mas valor é zero", () => {
		const text = "(C0) COSIP Municipal\n0,0000,00000032,940,000,000,000,000,000000".replace("32,94", "0,00");
		expect(extractCosip(text)).toBe(0);
	});

	it("não captura números errados de outras linhas quando qty/price não são zero", () => {
		const text = "(C0) COSIP Municipal\n590\n213\n800";
		expect(extractCosip(text)).toBeUndefined();
	});

	it("não captura telefone 0800 da linha de iluminação pública", () => {
		const text = "Iluminação pública: Municipio - 0800 000-0000";
		expect(extractCosip(text)).toBeUndefined();
	});

	it("fallback genérico: 'COSIP R$ 15,30'", () => {
		expect(extractCosip("COSIP R$ 15,30")).toBeCloseTo(15.3, 2);
	});

	it("retorna undefined quando não há COSIP", () => {
		expect(extractCosip("Consumo kWh 350 Valor R$ 200,00")).toBeUndefined();
	});
});

describe("extractMultasJuros", () => {
	// Celesc: pdf-parse extrai descrição em uma linha e valores concatenados (sem espaços) na linha seguinte
	it("extrai Celesc — (AH) Juros + (AM) Multa + (8H) Correção somados (geradora UC 12345670)", () => {
		const text = [
			"(8H) Correção Monetária",
			"0,0000,0000002,560,000,000,000,000,000000",
			"(AH) Juros  02/2026",
			"0,0000,0000000,250,000,000,000,000,000000",
			"(AH) Juros  02/2026",
			"0,0000,0000003,620,000,000,000,000,000000",
			"(AM) Multa  02/2026",
			"0,0000,0000009,500,000,000,000,000,000000",
		].join("\n");
		expect(extractMultasJuros(text)).toBeCloseTo(15.93, 2);
	});

	it("extrai Celesc — receptora UC 7682212 (8H 0,65 + AH 0,08 + AH 0,92 + AM 6,96 = 8,61)", () => {
		const text = [
			"(8H) Correção Monetária",
			"0,0000,0000000,650,000,000,000,000,000000",
			"(AH) Juros  03/2026",
			"0,0000,0000000,080,000,000,000,000,000000",
			"(AH) Juros  03/2026",
			"0,0000,0000000,920,000,000,000,000,000000",
			"(AM) Multa  03/2026",
			"0,0000,0000006,960,000,000,000,000,000000",
		].join("\n");
		expect(extractMultasJuros(text)).toBeCloseTo(8.61, 2);
	});

	it("extrai linha combinada simples com diacríticos (outras distribuidoras)", () => {
		expect(extractMultasJuros("Multas, Juros e Correção Monetária 15,93")).toBeCloseTo(15.93, 2);
	});

	it("extrai linha combinada sem diacríticos", () => {
		expect(extractMultasJuros("Multas, Juros e Correcao Monetaria 15,93")).toBeCloseTo(15.93, 2);
	});

	it("extrai 'Multas e Juros'", () => {
		expect(extractMultasJuros("Multas e Juros 8,61")).toBeCloseTo(8.61, 2);
	});

	it("retorna undefined quando não há multas", () => {
		expect(extractMultasJuros("Consumo kWh 350 COSIP 18,05")).toBeUndefined();
	});

	it("ignora (C0) COSIP — não soma como multa", () => {
		const text = [
			"(C0) COSIP Municipal",
			"0,0000,00000018,050,000,000,000,000,000000",
		].join("\n");
		expect(extractMultasJuros(text)).toBeUndefined();
	});
});

// ---------------------------------------------------------------------------
// Layout Celesc 2026 (Lei 14.300 / GD2) — texto do pdf-parse, dados anonimizados
// ---------------------------------------------------------------------------

const CELESC_2026_GERADORA = [
	"RESIDENCIAL - RESIDENCIAL - B1 Residencial - MONOFÁSICO",
	"1.111.111.011-11",
	"15/10/202616/11/2026",
	"32",
	"16/12/2026",
	"(0P) Consumo TE",
	"KWH11,5010,3956294,550,024,5512,000,550,345710",
	"(0Q) Con TE Is I/P/C",
	"KWH158,0000,34571054,630,000,000,000,000,345710",
	"(0S) Consumo TUSD",
	"KWH11,5010,4738855,450,045,4512,000,650,414040",
	"(0T) Con TUSD Is P/C",
	"KWH138,4990,47047265,160,0065,1612,007,820,414040",
	"(12) EI mUC Me TE G2",
	"KWH176,4990,345710-61,010,000,000,000,000,345710",
	"(13) EI mUC Me TU G2",
	"KWH176,4990,334366-59,010,000,000,000,000,334366",
	"SUBTOTAL35,98",
	"(GY) COSIP Municipal",
	"0,0000,00000010,940,000,000,000,000,000000",
	"SUBTOTAL10,94",
	"TOTAL",
	"46,92",
	"Lida",
	"10000001Energia",
	"Único",
	"2.3012.4891,000000,00188",
	"10000001Energia injetada",
	"Único",
	"4.5295.5951,000000,001.066",
	"Unidade Consumidora",
	"1.111.111.011-11",
].join("\n");

const CELESC_2026_RECEPTORA = [
	"15/10/202616/11/2026",
	"32",
	"(0Q) Con TE Is I/P/C",
	"KWH313,0000,345710108,210,000,000,000,000,345710",
	"(0T) Con TUSD Is P/C",
	"KWH193,0000,49886096,280,0096,2817,0016,370,414040",
	"(12) EI oUC Me TE G2",
	"KWH343,0000,345710-118,570,000,000,000,000,345710",
	"(13) EI oUC Me TU G2",
	"KWH343,0000,334366-114,680,000,000,000,000,334366",
	"SUBTOTAL53,60",
	"(GY) COSIP Municipal",
	"0,0000,00000019,720,000,000,000,000,000000",
	"TOTAL",
	"73,32",
	"20000002Energia",
	"Único",
	"5.4365.7791,000000,00343",
	"Unidade Consumidora",
	"222.222.011-22",
].join("\n");

describe("parseEnergyBill — layout Celesc 2026", () => {
	it("geradora: injeção com separador de milhar, consumo do medidor concatenado, COSIP (GY)", () => {
		const r = parseEnergyBill(CELESC_2026_GERADORA);
		expect(r.energiaInjetada).toBe(1066);
		expect(r.consumoKwh).toBe(188);
		expect(r.cosip).toBe(10.94);
		expect(r.valorEnergia).toBe(46.92);
		expect(r.tipoUnidade).toBe("geradora");
		expect(r.unidadeConsumidora).toBe("1.111.111.011-11");
	});

	it("geradora: créditos compensados na própria UC (mUC) e valor do kWh de crédito", () => {
		const r = parseEnergyBill(CELESC_2026_GERADORA);
		expect(r.creditosCompensadosKwh).toBe(176.499);
		expect(r.tarifaCreditoKwh).toBe(0.680076);
	});

	it("tarifa sem impostos a partir dos códigos novos (0P–0T)", () => {
		expect(extractTariff(CELESC_2026_GERADORA)).toBe(0.75975);
	});

	it("período de leitura e dias faturados", () => {
		const r = parseEnergyBill(CELESC_2026_GERADORA);
		expect(r.leituraAnterior).toBe("15/10/2026");
		expect(r.leituraAtual).toBe("16/11/2026");
		expect(r.diasFaturados).toBe(32);
	});

	it("receptora: créditos de outra UC (oUC), consumo e COSIP", () => {
		const r = parseEnergyBill(CELESC_2026_RECEPTORA);
		expect(r.tipoUnidade).toBe("receptora");
		expect(r.creditosCompensadosKwh).toBe(343);
		expect(r.consumoKwh).toBe(343);
		expect(r.cosip).toBe(19.72);
		expect(r.valorEnergia).toBe(73.32);
		expect(r.unidadeConsumidora).toBe("222.222.011-22");
	});
});
