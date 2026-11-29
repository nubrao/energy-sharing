export default function FormulaExplainer() {
	return (
		<section className="bg-gray-50 rounded-2xl p-5 space-y-5 border border-gray-100">
			<h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Como o rateio funciona</h3>

			<div className="flex flex-col gap-1 text-sm">
				<div className="flex gap-2 items-stretch">
					<div className="flex-1 bg-green-50 border border-green-100 rounded-lg px-3 py-2.5">
						<p className="text-[10px] font-semibold text-green-500 uppercase tracking-wide mb-0.5">Cota</p>
						<p className="font-medium text-green-700">Geração ÷ unidades</p>
						<p className="text-[11px] text-green-600 mt-0.5">cada casa tem direito à mesma parte do que o sol gerou</p>
					</div>
					<div className="flex-1 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2.5">
						<p className="text-[10px] font-semibold text-blue-400 uppercase tracking-wide mb-0.5">Uso solar</p>
						<p className="font-medium text-blue-700">Autoconsumo + créditos</p>
						<p className="text-[11px] text-blue-500 mt-0.5">
							a geradora usa o sol direto durante o dia; todas usam créditos na fatura
						</p>
					</div>
				</div>

				<div className="flex justify-center text-gray-300 text-lg leading-none">↓</div>

				<div className="bg-amber-50 border border-amber-100 rounded-lg px-3 py-2.5">
					<p className="text-[10px] font-semibold text-amber-500 uppercase tracking-wide mb-0.5">Saldo em kWh</p>
					<p className="font-medium text-amber-700">Saldo anterior + cota − uso</p>
					<p className="text-[11px] text-amber-600 mt-0.5">
						o que sobra fica guardado como crédito (60 meses) e continua sendo da casa que não usou
					</p>
				</div>

				<div className="flex justify-center text-gray-300 text-lg leading-none">↓</div>

				<div className="bg-purple-50 border border-purple-100 rounded-lg px-3 py-2.5">
					<p className="text-[10px] font-semibold text-purple-400 uppercase tracking-wide mb-0.5">Acerto</p>
					<p className="font-medium text-purple-700">Saldo negativo compra kWh de quem tem saldo</p>
					<p className="text-[11px] text-purple-500 mt-0.5">
						pelo valor do kWh de crédito (TE + TUSD compensadas). Fora isso, cada casa paga a própria fatura.
					</p>
				</div>
			</div>

			<div className="bg-white border border-gray-200 rounded-lg p-3 font-mono text-xs text-gray-400 space-y-1">
				<p>autoconsumo = geração − injeção</p>
				<p>cota[u] = geração × percentual[u]</p>
				<p>uso[u] = créditos[u] (+ autoconsumo, se geradora)</p>
				<p>saldo[u] = saldoAnterior[u] + cota[u] − uso[u]</p>
				<p>saldo &lt; 0 → compra |saldo| kWh × valorKwh</p>
				<p className="text-gray-300 pt-1">Σ acertos = 0 · Σ saldos ≈ créditos na distribuidora</p>
			</div>

			<details className="group">
				<summary className="cursor-pointer text-xs font-semibold text-gray-400 uppercase tracking-wide list-none flex items-center gap-1 select-none">
					<span className="transition-transform group-open:rotate-90 inline-block">▶</span> O que preencher em cada campo
				</summary>
				<div className="mt-3 space-y-2.5 text-sm text-gray-500">
					<div>
						<p className="font-medium text-gray-600">Créditos usados (kWh)</p>
						<p className="text-xs mt-0.5">
							Energia compensada na fatura. Na Celesc: quantidade da linha <strong className="text-gray-600">“(12) EI … TE G2”</strong> (mUC = da própria
							unidade, oUC = de outra unidade). Preenchido pelo PDF.
						</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">Saldo anterior (kWh)</p>
						<p className="text-xs mt-0.5">
							Saldo final da casa no mês passado. No primeiro mês, divida o saldo de créditos que já existia na distribuidora entre as casas (ou use 0).
						</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">Geração do inversor (kWh)</p>
						<p className="text-xs mt-0.5">
							Soma diária do app do inversor do dia seguinte à leitura anterior até o dia da leitura atual (mesmos dias da fatura).
						</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">Valor do kWh de crédito (R$/kWh)</p>
						<p className="text-xs mt-0.5">
							Quanto cada kWh de crédito abate na fatura: TE + TUSD compensada. Desde a Lei 14.300, parte do Fio B não é compensada (60% em 2026),
							por isso é menor que a tarifa cheia.
						</p>
					</div>
					<div>
						<p className="font-medium text-gray-600">Fatura, COSIP e multas</p>
						<p className="text-xs mt-0.5">
							Informativos: cada casa paga a própria fatura (custo mínimo, impostos, iluminação pública e eventuais multas).
						</p>
					</div>
				</div>
			</details>
		</section>
	);
}
