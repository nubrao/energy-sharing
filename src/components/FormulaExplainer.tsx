export default function FormulaExplainer() {
	return (
		<section className="bg-gray-50 rounded-2xl p-5 space-y-4 border border-gray-100">
			<h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
				Como funciona o rateio por cota
			</h3>

			<p className="text-sm text-gray-500">
				Cada unidade recebe uma fatura separada da distribuidora. Mas como todas
				compartilham a mesma geração solar, o valor cobrado em cada fatura nem sempre
				reflete o uso real de cada uma. O rateio calcula{" "}
				<strong className="text-gray-700">o acerto financeiro entre as unidades</strong>{" "}
				— quem deve transferir quanto para quem — antes de cada uma pagar sua fatura.
			</p>

			<ol className="space-y-2.5 text-sm text-gray-600">
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">1.</span>
					<span>
						Calculamos o quanto de energia veio da <strong className="text-gray-700">rede elétrica</strong>:
						consumo total − energia gerada pelos painéis. Só essa parte tem custo — a
						energia solar já está incluída nas faturas de cada unidade.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">2.</span>
					<span>
						Descobrimos o <strong className="text-gray-700">preço por kWh da rede</strong>:
						somamos os valores de energia (TE + TUSD) de todas as faturas e dividimos
						pela energia que veio da rede. Esse é o custo real de cada kWh consumido além
						do que os painéis produziram.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">3.</span>
					<span>
						A <strong className="text-gray-700">cota</strong> é a fatia de geração solar
						que cabe a cada unidade: energia gerada ÷ número de unidades. Todas recebem
						partes iguais. <br />
						O <strong className="text-gray-700">excedente</strong> = consumo
						da unidade − cota. <br />
						Saldo <strong className="text-gray-700">positivo</strong>: consumiu mais do que sua cota solar.<br />
						Saldo <strong className="text-gray-700">negativo</strong>: consumiu menos.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">4.</span>
					<span>
						O <strong className="text-gray-700">custo justo</strong> = excedente × preço/kWh —
						quanto cada unidade deveria pagar à rede com base no seu uso real.
					</span>
				</li>
				<li className="flex gap-2.5">
					<span className="shrink-0 font-bold text-blue-400">5.</span>
					<span>
						A <strong className="text-gray-700">compensação</strong> = custo justo − valor
						da fatura. Como o valor cobrado pela distribuidora em cada fatura nem sempre
						bate com o uso real, a compensação é o{" "}
						<em>ajuste entre as unidades</em>:{" "}
						<strong className="text-gray-700">positivo</strong> = esta unidade deve
						repassar esse valor a outra;{" "}
						<strong className="text-gray-700">negativo</strong> = esta unidade deve receber
						de outra. A soma de todas as compensações é sempre zero.
					</span>
				</li>
			</ol>

			<div className="bg-white border border-gray-200 rounded-lg p-3 font-mono text-xs text-gray-400 space-y-1">
				<p>energiaRede = consumoTotal − energiaGerada</p>
				<p>custoKwh = custoTotal / energiaRede</p>
				<p>cota = energiaGerada / nUnidades</p>
				<p>excedente = consumo − cota</p>
				<p>custoJusto = excedente × custoKwh</p>
				<p>compensação = custoJusto − valorDaFatura</p>
				<p className="text-gray-300 pt-1">∑ compensação = 0 (invariante)</p>
			</div>

			<p className="text-xs text-gray-400">
				<strong>Consumo total (kWh):</strong> informe o consumo bruto da unidade,
				antes de qualquer desconto de geração distribuída. Esse número aparece na
				fatura como &ldquo;Energia Ativa&rdquo;, &ldquo;Total Consumido&rdquo; ou
				similar — é a leitura do medidor, não o valor após compensação solar.
			</p>

			<div className="border-t border-gray-100 pt-4 space-y-2.5">
				<h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
					Como encontrar o valor de energia na fatura?
				</h4>
				<ul className="space-y-2 text-sm text-gray-500">
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							O campo <strong className="text-gray-600">Valor da fatura (R$)</strong> deve
							ser o valor de energia cobrado pela distribuidora — a parte de{" "}
							<strong className="text-gray-600">TE + TUSD</strong> (tarifa de energia +
							tarifa de uso do sistema de distribuição). Esses são os únicos itens que
							entram no rateio.
						</span>
					</li>
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							A fatura pode ter <strong className="text-gray-600">várias linhas</strong> de
							TE e TUSD — por faixas de consumo ou tipo de tarifa. Some todas elas para
							chegar ao valor total de energia daquela unidade.
						</span>
					</li>
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							Se houver compensação solar já aplicada pela distribuidora, o{" "}
							<strong className="text-gray-600">subtotal de energia</strong> já reflete
							esse desconto — use esse subtotal diretamente.
						</span>
					</li>
					<li className="flex gap-2">
						<span className="shrink-0 text-gray-300">›</span>
						<span>
							<strong className="text-gray-600">Não inclua</strong> COSIP (contribuição de
							iluminação pública), juros, multas, bandeiras tarifárias ou outros encargos
							— esses valores são individuais de cada unidade e não entram no rateio.
						</span>
					</li>
				</ul>
			</div>
		</section>
	);
}