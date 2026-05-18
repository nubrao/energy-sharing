export default function FormulaExplainer() {
	return (
		<section className="bg-gray-50 rounded-2xl p-5 space-y-5 border border-gray-100">
			<h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
				Como o rateio funciona
			</h3>

			{/* Visual flow */}
			<div className="flex flex-col gap-1 text-sm">
				{/* Row 1 */}
				<div className="flex gap-2 items-stretch">
					<div className="flex-1 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2.5">
						<p className="text-[10px] font-semibold text-blue-400 uppercase tracking-wide mb-0.5">Entrada</p>
						<p className="font-medium text-blue-700">Geração + Injeção → Autoconsumo</p>
						<p className="text-[11px] text-blue-500 mt-0.5">geração − injeção = energia usada na própria unidade</p>
					</div>
					<div className="flex-1 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2.5">
						<p className="text-[10px] font-semibold text-blue-400 uppercase tracking-wide mb-0.5">Custo Bruto</p>
						<p className="font-medium text-blue-700">Consumo × Tarifa</p>
						<p className="text-[11px] text-blue-500 mt-0.5">quanto cada unidade pagaria <em>sem</em> solar</p>
					</div>
				</div>

				{/* Arrow down */}
				<div className="flex justify-center text-gray-300 text-lg leading-none">↓</div>

				{/* Row 2 */}
				<div className="bg-green-50 border border-green-100 rounded-lg px-3 py-2.5">
					<p className="text-[10px] font-semibold text-green-500 uppercase tracking-wide mb-0.5">Economia Total</p>
					<p className="font-medium text-green-700">Σ Custo Bruto − Σ Fatura Líquida</p>
					<p className="text-[11px] text-green-600 mt-0.5">
						quanto o grupo todo economizou com o solar —{" "}
						<strong>dividido em partes iguais</strong> entre as unidades
					</p>
				</div>

				{/* Arrow down */}
				<div className="flex justify-center text-gray-300 text-lg leading-none">↓</div>

				{/* Row 3 */}
				<div className="flex gap-2 items-stretch">
					<div className="flex-1 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2.5">
						<p className="text-[10px] font-semibold text-amber-500 uppercase tracking-wide mb-0.5">Custo Justo</p>
						<p className="font-medium text-amber-700">Custo Bruto − Benefício</p>
						<p className="text-[11px] text-amber-600 mt-0.5">o que cada uma <em>deveria</em> ter pago</p>
					</div>
					<div className="flex-1 bg-purple-50 border border-purple-100 rounded-lg px-3 py-2.5">
						<p className="text-[10px] font-semibold text-purple-400 uppercase tracking-wide mb-0.5">Transferência</p>
						<p className="font-medium text-purple-700">Fatura Líquida − Custo Justo</p>
						<p className="text-[11px] text-purple-500 mt-0.5">quem paga / recebe para equilibrar</p>
					</div>
				</div>
			</div>

			{/* Formulas */}
			<div className="bg-white border border-gray-200 rounded-lg p-3 font-mono text-xs text-gray-400 space-y-1">
				<p>autoconsumo = geracaoApp − injecaoRede</p>
				<p>custoBruto[u] = consumo[u] × precoKwh</p>
				<p>economiaTotal = Σ custoBruto − Σ faturaLiquida</p>
				<p>beneficio = economiaTotal ÷ nUnidades</p>
				<p>custoJusto[u] = custoBruto[u] − beneficio</p>
				<p>transferencia[u] = faturaLiquida[u] − custoJusto[u]</p>
				<p className="text-gray-300 pt-1">∑ transferencia = 0 (invariante)</p>
			</div>

			{/* Field guide — collapsible */}
			<details className="group">
				<summary className="cursor-pointer text-xs font-semibold text-gray-400 uppercase tracking-wide list-none flex items-center gap-1 select-none">
					<span className="transition-transform group-open:rotate-90 inline-block">▶</span>
					{" "}O que preencher em cada campo
				</summary>

				<div className="mt-3 space-y-2.5 text-sm text-gray-500">
					<div>
						<p className="font-medium text-gray-600">Consumo bruto (kWh)</p>
						<p className="text-xs mt-0.5">Total consumido no período, sem descontos de GD. Na Celesc: soma de <strong className="text-gray-600">Consumo TE + Consumo TUSD</strong> em kWh.</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">Valor da fatura (R$)</p>
						<p className="text-xs mt-0.5">Valor total impresso na conta, <strong>incluindo</strong> COSIP, juros e multas. O sistema desconta esses itens ao calcular a fatura líquida.</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">COSIP (R$)</p>
						<p className="text-xs mt-0.5">Contribuição de Iluminação Pública — cobrança municipal fixa, excluída do rateio.</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">Multas / Juros (R$)</p>
						<p className="text-xs mt-0.5">Encargos por atraso, quando houver. Excluídos do rateio — cada unidade arca com os seus.</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">Tarifa média (R$/kWh)</p>
						<p className="text-xs mt-0.5">Preço médio por kWh (TE + TUSD). Preenchido automaticamente ao carregar o PDF.</p>
					</div>
				</div>
			</details>
		</section>
	);
}
