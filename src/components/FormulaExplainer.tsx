export default function FormulaExplainer() {
	return (
		<section className="bg-gray-50 rounded-2xl p-5 space-y-4 border border-gray-100">
			<h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
				Como funciona o rateio por cota
			</h3>

			<ol className="space-y-2.5 text-sm text-gray-600">
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">1.</span>
					<span>
						Calculamos a <strong className="text-gray-700">energia da rede</strong>:
						consumo total − energia gerada. Apenas essa parcela tem custo — a geração
						já foi paga pela geradora.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">2.</span>
					<span>
						Obtemos o <strong className="text-gray-700">custo por kWh</strong>:
						custo total de energia ÷ energia da rede. O custo total é a soma dos
						valores de energia (TE + TUSD) de todas as faturas.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">3.</span>
					<span>
						A <strong className="text-gray-700">cota</strong> de cada unidade =
						energia gerada ÷ número de unidades. Todas recebem a mesma cota.
						O <strong className="text-gray-700">excedente</strong> = consumo − cota
						(positivo: consumiu mais; negativo: consumiu menos).
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">4.</span>
					<span>
						O <strong className="text-gray-700">custo justo</strong> = excedente × custo/kWh —
						o que seria justo cada unidade pagar pelo uso da rede.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">5.</span>
					<span>
						A <strong className="text-gray-700">compensação</strong> = custo justo − valor pago.
						Como cada unidade já pagou sua própria fatura, a compensação é apenas o{" "}
						<em>ajuste</em>: positivo significa que a unidade deve ressarcir alguém;
						negativo, que deve receber de volta.
					</span>
				</li>
			</ol>

			<div className="bg-white border border-gray-200 rounded-lg p-3 font-mono text-xs text-gray-400 space-y-1">
				<p>energiaRede = consumoTotal − energiaGerada</p>
				<p>custoKwh = custoTotal / energiaRede</p>
				<p>cota = energiaGerada / nUnidades</p>
				<p>excedente = consumo − cota</p>
				<p>custoJusto = excedente × custoKwh</p>
				<p>compensação = custoJusto − valorPago</p>
				<p className="text-gray-300 pt-1">∑ compensação = 0 (invariante)</p>
			</div>

			<p className="text-xs text-gray-400">
				<strong>Consumo total (kWh):</strong> informe o consumo bruto da unidade
				antes da compensação de geração distribuída. Esse valor aparece na fatura
				como &ldquo;Energia Ativa&rdquo; ou &ldquo;Total Consumido&rdquo;.
			</p>

			<div className="border-t border-gray-100 pt-4 space-y-2.5">
				<h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
					Como encontrar o custo de energia na fatura?
				</h4>
				<ul className="space-y-2 text-sm text-gray-500">
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							O campo <strong className="text-gray-600">Valor pago (R$)</strong> deve ser
							preenchido com o valor de energia da fatura de cada unidade — é o que
							ela efetivamente pagou à distribuidora. A compensação final ajusta
							a diferença entre o que foi pago e o que seria justo.
						</span>
					</li>
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							A fatura pode ter <strong className="text-gray-600">múltiplas linhas</strong> de
							TE e TUSD — por faixas de consumo ou tipo de tarifa. Some todas elas.
							Esse total é o <em>valor pago</em> daquela unidade.
						</span>
					</li>
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							Compensações de energia solar já estão refletidas no{" "}
							<strong className="text-gray-600">subtotal de energia</strong> — use
							esse valor diretamente.
						</span>
					</li>
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							<strong className="text-gray-600">Não inclua</strong> COSIP (iluminação
							pública), juros, multas ou outros encargos — eles não fazem parte do
							rateio de energia.
						</span>
					</li>
				</ul>
			</div>
		</section>
	);
}
