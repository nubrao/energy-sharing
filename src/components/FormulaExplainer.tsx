export default function FormulaExplainer() {
	return (
		<section className="bg-gray-50 rounded-2xl p-5 space-y-4 border border-gray-100">
			<h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
				Como o rateio funciona
			</h3>

			<p className="text-sm text-gray-500">
				Todas as unidades compartilham a mesma geração solar, mas cada uma recebe uma
				fatura diferente da distribuidora. O rateio descobre{" "}
				<strong className="text-gray-700">quanto cada unidade deveria ter pago</strong>{" "}
				se o benefício da energia solar fosse dividido em partes iguais, e então
				calcula quem precisa transferir dinheiro para quem antes de cada um pagar sua
				conta.
			</p>

			<ol className="space-y-3 text-sm text-gray-600">
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">1.</span>
					<span>
						Primeiro calculamos o{" "}
						<strong className="text-gray-700">autoconsumo</strong>: a energia que os
						painéis geraram e que a própria unidade geradora usou antes de injetar o
						restante na rede. É simples: geração total do inversor menos o que foi
						injetado na rede.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">2.</span>
					<span>
						Com isso, calculamos o{" "}
						<strong className="text-gray-700">custo bruto</strong> de cada unidade: o
						quanto ela teria pago se não existisse nenhum desconto solar. É só pegar o
						consumo de kWh da unidade e multiplicar pela tarifa média informada. Esse
						valor representa o cenário hipotético "sem geração distribuída".
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">3.</span>
					<span>
						Comparamos o custo bruto total de todas as unidades com o que elas{" "}
						<em>de fato pagaram</em> (fatura líquida, sem COSIP e sem juros). A diferença
						é a <strong className="text-gray-700">economia total</strong> que a geração
						solar trouxe para o grupo. Essa economia é dividida em partes iguais: cada
						unidade tem direito ao mesmo benefício.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">4.</span>
					<span>
						O <strong className="text-gray-700">custo justo</strong> de cada unidade é o
						custo bruto dela menos a fatia igual da economia. É o valor que ela deveria
						ter pago com o benefício solar dividido corretamente.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">5.</span>
					<span>
						Por fim, comparamos o que cada unidade{" "}
						<strong className="text-gray-700">pagou de verdade</strong> (fatura líquida)
						com o que ela <strong className="text-gray-700">deveria ter pago</strong>{" "}
						(custo justo). Se pagou mais do que o justo, ela recebe de volta. Se pagou
						menos, ela completa a diferença para outra unidade. A soma de todas as
						transferências é sempre zero: ninguém ganha nem perde além do que é justo.
					</span>
				</li>
			</ol>

			<div className="bg-white border border-gray-200 rounded-lg p-3 font-mono text-xs text-gray-400 space-y-1">
				<p>autoconsumo = geracaoApp - injecaoRede</p>
				<p>custoBruto[u] = consumo[u] × precoKwh</p>
				<p>economiaTotal = soma(custoBruto) - soma(faturaLiquida)</p>
				<p>beneficio = economiaTotal ÷ nUnidades</p>
				<p>custoJusto[u] = custoBruto[u] - beneficio</p>
				<p>transferencia[u] = faturaLiquida[u] - custoJusto[u]</p>
				<p className="text-gray-300 pt-1">∑ transferencia = 0 (invariante)</p>
			</div>

			<div className="border-t border-gray-100 pt-4 space-y-3">
				<h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
					O que preencher em cada campo
				</h4>

				<div className="space-y-3 text-sm text-gray-500">
					<div>
						<p className="font-medium text-gray-600 mb-1">Consumo bruto (kWh)</p>
						<p>
							É o quanto a unidade consumiu de energia no período, antes de qualquer
							desconto de geração distribuída. Na fatura Celesc, some as linhas{" "}
							<strong className="text-gray-600">Consumo TE</strong> e{" "}
							<strong className="text-gray-600">Consumo TUSD</strong> em kWh. Esse
							número representa o consumo real da unidade, como se não houvesse solar.
						</p>
					</div>

					<div>
						<p className="font-medium text-gray-600 mb-1">Valor da fatura (R$)</p>
						<p>
							É o valor de energia que a distribuidora cobrou, já com os créditos solares
							aplicados. Some apenas as linhas de{" "}
							<strong className="text-gray-600">TE e TUSD</strong> em reais. Não inclua
							COSIP, juros, multas ou bandeiras tarifárias: esses cobranças são
							individuais e ficam de fora do rateio.
						</p>
					</div>

					<div>
						<p className="font-medium text-gray-600 mb-1">COSIP (R$)</p>
						<p>
							A Contribuição de Iluminação Pública é uma cobrança municipal fixa que
							aparece na fatura mas não tem nada a ver com o consumo de energia. Por isso
							ela é excluída do rateio e cada unidade paga a sua própria, sem dividir com
							as demais.
						</p>
					</div>

					<div>
						<p className="font-medium text-gray-600 mb-1">Tarifa média (R$/kWh)</p>
						<p>
							É o preço médio de cada kWh, somando TE e TUSD. Na fatura Celesc com duas
							faixas de consumo, some as tarifas unitárias de cada faixa e divida por
							dois para cada componente, depois some TE e TUSD. O sistema preenche isso
							automaticamente ao carregar o PDF da geradora.
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}