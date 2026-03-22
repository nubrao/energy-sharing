/**
 * Parsing de faturas de energia elétrica em texto plano.
 *
 * Estratégia: regex tolerantes que cobrem os formatos mais comuns das
 * distribuidoras brasileiras (CEMIG, Enel, CPFL, Light, Neoenergia, etc.)
 * Fallback para null em qualquer campo não encontrado.
 */

export type ParsedBill = {
	consumoKwh?: number;
	valorEnergia?: number;
	energiaGerada?: number;
	energiaInjetada?: number;
	/** Indica se o PDF parece ser uma fatura de energia elétrica */
	documentoValido: boolean;
	/** Tipo detectado da unidade com base no conteúdo da fatura */
	tipoUnidade: "geradora" | "receptora";
	/** Fração entre 0 e 1 dos campos encontrados */
	confidence: number;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Converte string brasileira (ex: "1.234,56") para number */
function parseBR(raw: string): number {
	return parseFloat(raw.replace(/\./g, "").replace(",", "."));
}

/**
 * Procura o primeiro match de um dos padrões no texto e retorna o valor numérico.
 * Cada padrão deve ter exatamente um grupo de captura com o número.
 */
function extract(text: string, patterns: RegExp[]): number | undefined {
	for (const re of patterns) {
		const m = text.match(re);
		if (m?.[1]) {
			const n = parseBR(m[1]);
			if (!isNaN(n)) return n;
		}
	}
	return undefined;
}

// ---------------------------------------------------------------------------
// Padrões de cada campo
// ---------------------------------------------------------------------------

const CONSUMO_PATTERNS = [
	// "Consumo ativo  kWh  350"  ou  "Consumo kWh 350,00"
	/consumo\s+(?:ativo\s+)?kwh\s+([\d.,]+)/i,
	// "Energia Elétrica  kWh  350"
	/energia\s+el[eé]trica\s+kwh\s+([\d.,]+)/i,
	// "Total de Consumo: 350 kWh"
	/total\s+de\s+consumo\s*[:\-]?\s*([\d.,]+)\s*kwh/i,
	// "Consumo faturado: 350 kWh"
	/consumo\s+faturado\s*[:\-]?\s*([\d.,]+)\s*kwh/i,
	// linha genérica "350 kWh" perto da palavra "consumo" — usada como fallback
	/consumo[^\n]{0,30}([\d.,]+)\s*kwh/i,
	// CELESC: linha de medição "Energia Único [leitAnterior] [leitAtual] [fator] [perda] [consumo]"
	/energia\s+[úu]nico\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+([\d.,]+)/i,
];

const VALOR_ENERGIA_PATTERNS = [
	// "TE + TUSD  R$ 234,56"  ou  "Tarifa de Energia  234,56"
	/(?:te\s*\+\s*tusd|tarifa\s+de\s+energia)\s+r?\$?\s*([\d.,]+)/i,
	// "Total Energia Elétrica  234,56"
	/total\s+energia\s+el[eé]trica\s+r?\$?\s*([\d.,]+)/i,
	// "Energia Ativa  Valor  234,56"
	/energia\s+ativa[^\n]{0,40}r?\$?\s*([\d.,]+)/i,
	// "Subtotal Energia  234,56"
	/subtotal\s+energia[^\n]{0,20}r?\$?\s*([\d.,]+)/i,
	// CELESC / genérico: primeira linha "SUBTOTAL348,16" ou "SUBTOTAL 348,16" (encargos de energia líquidos)
	/^SUBTOTAL\s*([\d.,]+)/im,
];

const ENERGIA_GERADA_PATTERNS = [
	// "Energia gerada  kWh  500"
	/energia\s+gerada\s+(?:solar\s+)?kwh\s+([\d.,]+)/i,
	/energia\s+gerada[^\n]{0,20}([\d.,]+)\s*kwh/i,
	// "Geração própria  500 kWh"
	/gera[çc][aã]o\s+(?:pr[oó]pria|fotovoltaica)\s+(?:kwh\s+)?([\d.,]+)/i,
];

const ENERGIA_INJETADA_PATTERNS = [
	// CELESC: linha de medição "Energia injetada Único [anterior] [atual] [fator] [perda] [consumo]"
	// Tem prioridade sobre as linhas de tarifa (0R)/(0S) que mostram valor compensado, não o total injetado
	/energia\s+injetada\s+[uú]nico\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+([\d.,]+)/i,
	// "Energia injetada  kWh  480"
	/energia\s+injetada\s+kwh\s+([\d.,]+)/i,
	/energia\s+injetada[^\n]{0,20}([\d.,]+)\s*kwh/i,
	// "Crédito de energia  480 kWh"  or  "Crédito de energia kWh  480"
	/cr[eé]dito\s+de\s+energia\s+(?:kwh\s+)?([\d.,]+)(?:\s*kwh)?/i,
	// "Energia compensada  480 kWh"
	/energia\s+compensada[^\n]{0,20}([\d.,]+)\s*kwh/i,
	// CELESC: "Energia Inj. TUSD KWH 197,000" ou "Energia Inj. TUSDKWH393,000" (colunas concatenadas no PDF)
	// \d{3} para capturar exatamente 3 casas decimais e evitar absorver a coluna seguinte
	/energia\s+inj\w*\.?\s+tusd\s*kwh\s*(\d+[,.]\d{3})/i,
];

// ---------------------------------------------------------------------------
// Função principal
// ---------------------------------------------------------------------------

/**
 * CELESC: Soma todas as linhas de medição "Energia Único ..." que NÃO sejam
 * "Energia injetada", pois a UC pode ter múltiplos medidores de consumo.
 * Ex: medidor bifásico + ponto de consumo adicional.
 * Fallback: soma itens "(0D) Consumo TE" quando os medidores têm colunas concatenadas
 * (comum em PDFs extraídos pelo pdf-parse onde os espaços entre colunas são perdidos).
 */
function extractCelescConsumoTotal(text: string): number | undefined {
	// Prioridade 1: linha de medidor com colunas separadas por espaço
	// "[número] Energia Único [anterior] [atual] [fator] [perda] [consumo]"
	// Exclui variantes que contenham "injetada"
	const re =
		/^(?!.*injetada).*energia\s+[úu]nico\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+([\d.,]+)/gim;
	let total = 0;
	let count = 0;
	let m: RegExpExecArray | null;
	while ((m = re.exec(text)) !== null) {
		const n = parseBR(m[1]);
		if (!isNaN(n)) {
			total += n;
			count++;
		}
	}
	if (count > 0) return total;

	// Prioridade 2: itens "(0D) Consumo TE" — funciona mesmo quando as colunas são concatenadas
	// Ex: "(0D) Consumo TE\nKWH150,0000,373933..." → captura "150,000" (3 casas decimais)
	const re0D = /\(0D\)\s+Consumo\s+TE\s+KWH\s*(\d+[,.]\d{3})/gi;
	while ((m = re0D.exec(text)) !== null) {
		const n = parseBR(m[1]);
		if (!isNaN(n)) {
			total += n;
			count++;
		}
	}
	return count > 0 ? total : undefined;
}

export function parseEnergyBill(text: string): ParsedBill {
	// Normaliza: colapsa múltiplos espaços, mantém quebras de linha
	const normalized = text.replace(/[ \t]+/g, " ").trim();

	// Valida se parece ser uma fatura de energia (deve conter 'kWh' ou 'consumo')
	const documentoValido = /kwh/i.test(normalized) || /consumo/i.test(normalized);

	// Detecta tipo da unidade: geradora se tiver produção própria
	const isGeradora =
		/energia\s+gerada/i.test(normalized) ||
		/gera[çc][aã]o\s+(?:pr[oó]pria|fotovoltaica)/i.test(normalized) ||
		/energia\s+injetada\s+[uú]nico/i.test(normalized); // CELESC: medidor de injeção
	const tipoUnidade: "geradora" | "receptora" = isGeradora ? "geradora" : "receptora";

	// Consumo: tenta a soma de medidores CELESC primeiro, senão os padrões genéricos
	const consumoKwh =
		extractCelescConsumoTotal(normalized) ??
		extract(normalized, CONSUMO_PATTERNS);
	const valorEnergia = extract(normalized, VALOR_ENERGIA_PATTERNS);
	const energiaGerada = extract(normalized, ENERGIA_GERADA_PATTERNS);
	const energiaInjetada = extract(normalized, ENERGIA_INJETADA_PATTERNS);

	const found = [consumoKwh, valorEnergia, energiaGerada, energiaInjetada].filter(
		(v) => v !== undefined
	).length;
	const confidence = found / 4;

	return { consumoKwh, valorEnergia, energiaGerada, energiaInjetada, documentoValido, tipoUnidade, confidence };
}
