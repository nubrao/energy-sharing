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
	/**
	 * Tarifa média por kWh (TE + TUSD) extraída da fatura em R$.
	 * Calculada como soma dos preços unitários das linhas (0D) e (0E) da Celesc,
	 * ou como média ponderada total_R$ / total_kWh quando há múltiplas faixas.
	 */
	precoKwh?: number;
	/** COSIP / CIP (Contribuição de Iluminação Pública) em R$ */
	cosip?: number;
	/** Multas, juros e correção monetária em R$ (ex: atraso no pagamento) */
	multasJuros?: number;
	/** Indica se o PDF parece ser uma fatura de energia elétrica */
	documentoValido: boolean;
	/** Tipo detectado da unidade com base no conteúdo da fatura */
	tipoUnidade: "geradora" | "receptora";
	/** Fração entre 0 e 1 dos campos encontrados */
	confidence: number;
	/** Número da unidade consumidora (UC) extraído da fatura */
	unidadeConsumidora?: string;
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
	// CELESC tabela de rateio: "Consumo Geradora no Período Atual  393"
	/consumo\s+geradora\s+no\s+per[ií]odo\s+atual\s+([\d.,]+)/i,
	// CELESC tabela de rateio: "Consumo Beneficiária no Período Atual  590"
	/consumo\s+benefici[aá]ria\s+no\s+per[ií]odo\s+atual\s+([\d.,]+)/i,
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
	// CELESC: linha "TOTAL 81,96" — valor total da fatura (inclui COSIP, multas e juros).
	// Deve ter prioridade sobre SUBTOTAL para que o engine possa subtrair cosip/multasJuros.
	/^TOTAL\s+([\d.,]+)/im,
	// CELESC / genérico: primeira linha "SUBTOTAL348,16" ou "SUBTOTAL 348,16" (encargos de energia líquidos)
	// Usado como fallback quando não há linha TOTAL (ex: faturas sem multas/COSIP separados).
	/^SUBTOTAL\s*([\d.,]+)/im,
];

const ENERGIA_GERADA_PATTERNS = [
	// "Energia gerada  kWh  500"
	/energia\s+gerada\s+(?:solar\s+)?kwh\s+([\d.,]+)/i,
	/energia\s+gerada[^\n]{0,20}([\d.,]+)\s*kwh/i,
	// "Geração própria  500 kWh"
	/gera[çc][aã]o\s+(?:pr[oó]pria|fotovoltaica)\s+(?:kwh\s+)?([\d.,]+)/i,
];

const COSIP_PATTERNS = [
	// Genérico: "COSIP  R$ 12,34"  ou  "COSIP12,34"
	// [^\d\n] salta quaisquer caracteres não-numéricos até o primeiro número
	/\bcosip\b[^\d\n]{0,40}([\d.,]+)/i,
	// "CIP  R$ 12,34" (sigla isolada para evitar falsos positivos)
	/\bcip\b[^\d\n]{0,40}([\d.,]+)/i,
	// "Contrib. Iluminação Pública  12,34"  ou  "Contribuição de Iluminação Pública  R$ 12,34"
	/contrib\w*\.?\s+ilum\w*\.?\s+p[uú]b\w*\.?[^\d\n]{0,60}([\d.,]+)/i,
	// "Iluminação Pública R$ 12,34" — requer R$ antes do número para evitar capturar telefones (0800...)
	/ilumina[çc][aã]o\s+p[uú]blica[^\n]{0,40}r\$\s*([\d.,]+)/i,
];

/**
 * Extrai o valor do COSIP da fatura Celesc.
 *
 * Formato Celesc (colunas em linhas separadas no PDF):
 *   (C0) COSIP Municipal
 *   0,000          ← quantidade
 *   0,000000       ← preço unitário
 *   32,94          ← valor em R$  ← esta é a coluna que queremos
 *   0,00
 *   ...
 */
export function extractCosip(text: string): number | undefined {
	// Celesc: (C0) COSIP Municipal\n<valores concatenados sem espaço>
	// Estrutura fixa: qty=0,\d{3} (3 casas) + price=0,\d{6} (6 casas) + valor=\d+,\d{2}
	// Ex: "0,0000,00000032,940,00..." → 0,000 | 0,000000 | 32,94
	// \s* entre cada campo cobre tanto o formato concatenado quanto o separado por espaço
	const RE_C0 = /\(C0\)\s+COSIP\b[^\d\n]*\n?\s*0,\d{3}\s*0,\d{6}\s*(\d+,\d{2})/i;
	const m = RE_C0.exec(text);
	if (m) {
		const valor = parseBR(m[1]);
		if (!isNaN(valor) && valor >= 0) return valor;
	}

	// Fallback: outros formatos de fatura
	return extract(text, COSIP_PATTERNS);
}

// ---------------------------------------------------------------------------
// Multas, Juros e Correção Monetária
// ---------------------------------------------------------------------------

/**
 * Extrai multas, juros e correção monetária da fatura.
 * Retorna a soma de todos os valores encontrados acima de zero.
 *
 * Formatos comuns em faturas brasileiras:
 *   - "Multas, Juros e Correção Monetária  15,93"
 *   - Celesc: itens separados (8H) Correção Monetária + (AH) Juros MM/YYYY + (AM) Multa MM/YYYY
 *   - Genérico: "Multas, Juros e Correção Monetária  15,93"
 */
export function extractMultasJuros(text: string): number | undefined {
	// Normaliza: remove diacríticos para robustez com texto extraído de PDF
	const t = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

	let total = 0;
	let found = false;

	// Padrão 1: Celesc — descrição na linha 1, números concatenados na linha 2
	// Formato real extraído por pdf-parse:
	//   "(8H) Correção Monetária\n0,0000,0000002,560,000,..."
	//   "(AH) Juros  02/2026\n0,0000,0000000,250,000,..."
	// [^\n]* consome a linha de descrição (incluindo dígitos de data como "02/2026")
	// \s* entre os campos lida com 0 ou + espaços (na prática são 0)
	const RE_CELESC_CODES = /\((8h|ah|am)\)[^\n]*\n\s*0,\d{3}\s*0,\d{6}\s*(\d+,\d{2})/g;
	let m: RegExpExecArray | null;
	while ((m = RE_CELESC_CODES.exec(t)) !== null) {
		const n = parseBR(m[2]);
		if (!isNaN(n) && n > 0) {
			total += n;
			found = true;
		}
	}
	if (found) return Math.round(total * 100) / 100;

	// Padrão 2: linha combinada genérica — "Multas, Juros e Correção Monetária  15,93"
	// Pega o último valor R$ > 0 na linha que contém "multa(s)" e "juros"
	const lineMatch = /^[^\n]*multas?[^\n]*juros[^\n]*/m.exec(t);
	if (lineMatch) {
		const nums = [...lineMatch[0].matchAll(/(\d+,\d{2})\b/g)]
			.map((m) => parseBR(m[1]))
			.filter((n) => !isNaN(n) && n > 0 && n < 100_000);
		if (nums.length > 0) return nums[nums.length - 1];
	}

	// Padrão 3: componentes individuais para outras distribuidoras (CEMIG, Enel, etc.)
	const RE_INDIVIDUAL = [
		/\bmulta\s+(?:por\s+)?(?:atraso|mora)\b[^\d\n]{0,40}([\d.,]+)/,
		/\bjuros\s+(?:de\s+)?mora\b[^\d\n]{0,40}([\d.,]+)/,
		/\bjuros\s+s\/\s*atraso\b[^\d\n]{0,40}([\d.,]+)/,
		/correc.o\s+monetaria\b[^\d\n]{0,40}([\d.,]+)/,
	];
	const usedValues = new Set<number>();
	for (const re of RE_INDIVIDUAL) {
		const match = t.match(re);
		if (match?.[1]) {
			const n = parseBR(match[1]);
			if (!isNaN(n) && n > 0 && !usedValues.has(n)) {
				total += n;
				found = true;
				usedValues.add(n);
			}
		}
	}
	return found ? Math.round(total * 100) / 100 : undefined;
}

const ENERGIA_INJETADA_PATTERNS = [
	// CELESC multiline concatenado (formato real do pdf-parse): "Energia injetada" em linha própria,
	// seguido de "Único" em linha própria, depois linha numérica concatenada.
	// Ex: "1.4282.0761,000000,00648" → greedy ancora em ",000000", depois ",00" captura 648.
	// A âncora \n logo após "injetada" evita falso-positivo em formatos de linha única.
	/energia\s+injetada\n\s*[uú]nico\s*\n[^\n]*,\d{2}(\d+)(?!\d)/i,
	// CELESC linha única (tab/espaço separado): "Energia injetada  Único  0  590  1,00000  0,00  590"
	// Também cobre o formato "Energia injetada  Único  0,000  590,000  1,000000  0,000000  590,000"
	/energia\s+injetada\s+[uú]nico\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+[\d.,]+\s+([\d.,]+)/i,
	// CELESC: tabela de rateio — "Injeção no Período Atual  648" (tabela de 1 ou 2 colunas)
	// Requer valor isolado (não concatenado). Tabelas de 3 colunas podem não corresponder.
	/inje[çc][aã]o\s+no\s+per[ií]odo\s+atual\s+(\d{1,5})(?!\d)/i,
	// "Energia injetada  kWh  480"
	/energia\s+injetada\s+kwh\s+([\d.,]+)/i,
	/energia\s+injetada[^\n]{0,20}([\d.,]+)\s*kwh/i,
	// "Crédito de energia  480 kWh"  or  "Crédito de energia kWh  480"
	/cr[eé]dito\s+de\s+energia\s+(?:kwh\s+)?([\d.,]+)(?:\s*kwh)?/i,
	// "Energia compensada  480 kWh"
	/energia\s+compensada[^\n]{0,20}([\d.,]+)\s*kwh/i,
	// NOTA: "Energia Inj. TUSD KWH" removido — captura apenas a parcela de crédito da geradora,
	// não o total injetado na rede.
];

// ---------------------------------------------------------------------------
// Número da Unidade Consumidora
// ---------------------------------------------------------------------------

/**
 * Extrai o número da Unidade Consumidora (UC) da caixa de identificação da fatura.
 * Celesc apresenta "UNIDADE CONSUMIDORA" seguido do número em linha própria ou na mesma linha.
 * Ex: "UNIDADE CONSUMIDORA\n 12345670" ou "Unidade Consumidora: 12345670"
 */
function extractUnidadeConsumidora(text: string): string | undefined {
	const m = text.match(/unidade\s+consumidora\s*[:\n]?\s*(\d{5,10})/i);
	return m?.[1];
}

// ---------------------------------------------------------------------------
// Tarifa Celesc: extrai preço unitário TE + TUSD
// ---------------------------------------------------------------------------

/**
 * Extrai a tarifa média por kWh (TE + TUSD) da fatura Celesc.
 *
 * Estratégia primária: soma os preços unitários da primeira faixa encontrada:
 *   (0D) Consumo TE  — coluna: KWH  [qtd]  [preço_unit]  [valor_total]
 *   (0E) Consumo TUSD — idem
 * Ex: 0,396432 + 0,460250 = 0,856682 → ~0,857 R$/kWh
 *
 * Estratégia de fallback (múltiplas faixas):
 *   Soma todos os valores totâis (0D + 0E) e divide pela soma de todos os kWh.
 *   Garante média ponderada precisa mesmo com duas faixas tariárias.
 *
 * Formato Celesc (após normalização de espaços):
 *   "(0D) Consumo TE KWH [qtd] [preço_unit] [valor_total]"
 *   Ex: "(0D) Consumo TE KWH 150,000 0,396432 59,46"
 */
export function extractTariff(text: string): number | undefined {
	// Robustez Celesc: aceita tanto colunas com espaço quanto concatenadas.
	// Ex.: "KWH 150,000 0,373933 56,09" e "KWH150,0000,37393356,09"
	// Quantidade: 3 casas decimais; preço unitário: 6 casas decimais.
	// Fórmula: ((TE₁+TE₂+…)/n) + ((TUSD₁+TUSD₂+…)/n) — média por componente.
	const RE_TE = /\(0D\)\s+Consumo\s+TE\s+KWH\s*\d+[,.]\d{3}\s*([\d]+,[\d]{6})/gi;
	const RE_TUSD = /\(0E\)\s+Consumo\s+TUSD\s+KWH\s*\d+[,.]\d{3}\s*([\d]+,[\d]{6})/gi;

	const teValues: number[] = [];
	const tusdValues: number[] = [];

	let m: RegExpExecArray | null;
	while ((m = RE_TE.exec(text)) !== null) {
		const unitPrice = parseBR(m[1]);
		if (!isNaN(unitPrice)) teValues.push(unitPrice);
	}
	while ((m = RE_TUSD.exec(text)) !== null) {
		const unitPrice = parseBR(m[1]);
		if (!isNaN(unitPrice)) tusdValues.push(unitPrice);
	}

	if (teValues.length === 0 || tusdValues.length === 0) return undefined;

	const avgTE = teValues.reduce((s, v) => s + v, 0) / teValues.length;
	const avgTUSD = tusdValues.reduce((s, v) => s + v, 0) / tusdValues.length;
	return Math.round((avgTE + avgTUSD) * 1e6) / 1e6;
}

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
	const precoKwh = extractTariff(normalized);
	const cosip = extractCosip(normalized);
	const multasJuros = extractMultasJuros(normalized);

	const found = [consumoKwh, valorEnergia, energiaGerada, energiaInjetada].filter(
		(v) => v !== undefined
	).length;
	const confidence = found / 4;
	const unidadeConsumidora = extractUnidadeConsumidora(normalized);

	return { consumoKwh, valorEnergia, energiaGerada, energiaInjetada, precoKwh, cosip, multasJuros, documentoValido, tipoUnidade, confidence, unidadeConsumidora };
}
