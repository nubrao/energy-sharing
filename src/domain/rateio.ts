// Tipos do domínio
export type Unit = {
	id: string;
	name: string;
	consumoKwh: number;
	valorCobrado: number;
};

export type CalculationInput = {
	units: Unit[];
	/** Total gerado pelo sistema solar no período (autoconsumo + injetado), em kWh */
	energiageradaKwh: number;
	/** Opcional: substitui sum(valorCobrado) como custo total de energia (TE+TUSD) */
	custoTotalEnergia?: number;
};

export type UnitResult = {
	unitId: string;
	name: string;
	consumo: number;
	valorCobrado: number;
	custoJusto: number;
	compensacao: number;
	cota: number;
	excedente: number;
};

export type CalculationResult = {
	custoKwh: number;
	totalConsumo: number;
	totalCusto: number;
	energiageradaKwh: number;
	cotaKwh: number;
	results: UnitResult[];
	/** Alertas não-bloqueantes sobre o cálculo */
	warnings: string[];
};

function round2(value: number): number {
	return Math.round(value * 100) / 100;
}

/**
 * Rateio por cota de geração (modelo único).
 *
 * Cada unidade tem o valor cobrado pela distribuidora em sua fatura (valorCobrado).
 * O sistema calcula o acerto financeiro entre elas:
 *
 * energiaRede = consumoTotal − energiaGerada
 * custoKwh    = custoTotal / energiaRede  (0 quando energiaRede ≤ 0)
 * cota        = energiaGerada / nUnidades
 * excedente   = consumoUnit − cota
 * custoJusto  = excedente × custoKwh  (quanto seria justo cada unidade pagar)
 * compensacao = custoJusto − valorCobrado  (ajuste: + = deve ressarcir outra unidade, − = deve receber)
 *
 * Invariante: Σ compensacao = 0  (quando Σ valorCobrado = totalCusto)
 */
export function calcularRateio(input: CalculationInput): CalculationResult {
	const { units, energiageradaKwh: energiaGeradaKwh, custoTotalEnergia } = input;

	if (units.length < 2) {
		throw new Error("Pelo menos 2 unidades são necessárias");
	}
	if (!energiaGeradaKwh || energiaGeradaKwh <= 0) {
		throw new Error("Energia gerada total deve ser maior que zero");
	}

	for (const unit of units) {
		if (unit.consumoKwh < 0) throw new Error(`Consumo inválido para "${unit.name}"`);
	}

	const totalConsumo = units.reduce((s, u) => s + u.consumoKwh, 0);
	if (totalConsumo === 0) throw new Error("Consumo total não pode ser zero");

	// custoTotal: campo global tem precedência sobre soma individual
	const totalCusto = round2(
		custoTotalEnergia ?? units.reduce((s, u) => s + u.valorCobrado, 0)
	);

	// Apenas a energia consumida da rede (não coberta pela geração) tem custo
	const energiaRede = totalConsumo - energiaGeradaKwh;

	if (totalCusto <= 0 && energiaRede > 0) {
		throw new Error("Custo total de energia deve ser maior que zero");
	}

	const custoKwh = energiaRede <= 0 ? 0 : totalCusto / energiaRede;
	const cota = round2(energiaGeradaKwh / units.length);
	const cotaKwh = round2(cota * custoKwh);

	const results: UnitResult[] = units.map((unit) => {
		const excedente = round2(unit.consumoKwh - cota);
		// custoJusto: o que esta unidade deveria pagar pelo consumo acima/abaixo da cota
		const custoJusto = round2(excedente * custoKwh) || 0;
		// compensacao: diferença entre custo justo e o que já foi pago na fatura
		const compensacao = round2(custoJusto - unit.valorCobrado) || 0;
		return {
			unitId: unit.id,
			name: unit.name,
			consumo: unit.consumoKwh,
			valorCobrado: unit.valorCobrado,
			custoJusto,
			compensacao,
			cota,
			excedente,
		};
	});

	// Alertas não-bloqueantes
	const warnings: string[] = [];
	const custoKwhFinal = Math.round(custoKwh * 10000) / 10000;
	if (energiaRede > 0 && (custoKwhFinal < 0.2 || custoKwhFinal > 2)) {
		warnings.push(
			`Custo por kWh fora do intervalo esperado: R$ ${custoKwhFinal.toFixed(4)}/kWh (intervalo típico: R$ 0,20–2,00). Verifique os valores informados.`
		);
	}

	// Invariante: Σ(compensacao) = totalCusto − Σ(valorCobrado)  (= 0 quando Σ valorCobrado = totalCusto)
	// Corrige resíduo de arredondamento na unidade de maior |excedente|
	const sumValorCobrado = round2(units.reduce((s, u) => s + u.valorCobrado, 0));
	const expectedSum = round2(totalCusto - sumValorCobrado);
	const sumComp = round2(results.reduce((s, r) => s + r.compensacao, 0));
	const residual = round2(sumComp - expectedSum);
	if (residual !== 0) {
		const maxIdx = results.reduce(
			(best, r, idx) =>
				Math.abs(r.excedente) > Math.abs(results[best].excedente) ? idx : best,
			0
		);
		results[maxIdx].compensacao = round2(results[maxIdx].compensacao - residual);
	}

	return {
		custoKwh: custoKwhFinal,
		totalConsumo,
		totalCusto,
		energiageradaKwh: energiaGeradaKwh,
		cotaKwh,
		results,
		warnings,
	};
}
