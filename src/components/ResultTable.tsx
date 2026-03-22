import { useState, useRef } from "react";
import { type EnergySharingResult, type ExtractUnit } from "@/lib/energy-engine";
import { formatCurrency, formatNumber } from "@/lib/format";

type Props = {
	result: EnergySharingResult;
};

function InfoTip({ text }: { text: string }) {
	const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
	const btnRef = useRef<HTMLButtonElement>(null);

	function toggle() {
		if (pos) {
			setPos(null);
		} else {
			const rect = btnRef.current?.getBoundingClientRect();
			if (rect) setPos({ top: rect.top, left: rect.left + rect.width / 2 });
		}
	}

	return (
		<span className="inline-flex align-middle ml-1">
			<button
				ref={btnRef}
				type="button"
				onClick={toggle}
				className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-gray-200 hover:bg-blue-100 text-gray-400 hover:text-blue-500 text-[9px] font-bold cursor-pointer select-none transition-colors"
				aria-label="Saiba mais"
			>
				?
			</button>
			{pos && (
				<>
					<span
						className="fixed inset-0 z-[9998]"
						onClick={() => setPos(null)}
					/>
					<span
						className="fixed z-[9999] w-52 bg-gray-800 text-white text-xs rounded-xl px-3 py-2 leading-relaxed shadow-lg pointer-events-none"
						style={{ top: pos.top - 8, left: pos.left, transform: "translate(-50%, -100%)" }}
					>
						{text}
						<span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-800" />
					</span>
				</>
			)}
		</span>
	);
}

export default function ResultTable({ result }: Props) {
	return (
		<div className="space-y-5">
			{/* Fallback warning */}
			{result.usedFallback && (
				<div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-700">
					⚠ Autoconsumo estimado com base em 15% da injeção na rede. Isso acontece quando o total gerado pelo inversor é menor do que a injeção registrada na fatura. Verifique se os dados estão corretos.
				</div>
			)}

			{/* Summary cards */}
			<div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 uppercase tracking-wide">Autoconsumo</p>
					<p className="text-lg font-bold text-blue-800 mt-1">{formatNumber(result.autoconsumo)} kWh</p>
					<p className="text-[10px] text-blue-400 mt-1 leading-tight">energia gerada e usada antes de ir pra rede</p>
				</div>
				<div className="bg-green-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-green-600 uppercase tracking-wide">Economia Total</p>
					<p className="text-lg font-bold text-green-800 mt-1">{formatCurrency(result.economiaTotal)}</p>
					<p className="text-[10px] text-green-500 mt-1 leading-tight">quanto o grupo economizou com a geração solar</p>
				</div>
				<div className="bg-green-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-green-600 uppercase tracking-wide">Benefício / Unidade</p>
					<p className="text-lg font-bold text-green-800 mt-1">{formatCurrency(result.beneficioPorUnidade)}</p>
					<p className="text-[10px] text-green-500 mt-1 leading-tight">a parte da economia que cabe a cada unidade</p>
				</div>
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 uppercase tracking-wide">Total Pago</p>
					<p className="text-lg font-bold text-blue-800 mt-1">{formatCurrency(result.pagamentoRealTotal)}</p>
					<p className="text-[10px] text-blue-400 mt-1 leading-tight">soma das faturas líquidas de todas as unidades</p>
				</div>
			</div>

			{/* Per-unit cards — mobile only */}
			<div className="sm:hidden space-y-3">
				{result.extratoUnidades.map((u) => (
					<div key={u.idUnidade} className="border border-gray-100 rounded-xl p-3 space-y-2">
						<div className="flex items-center gap-2">
							<span className="font-medium text-gray-800 text-sm">{u.nomeUnidade}</span>
							<span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${u.tipoUnidade === "GERADORA" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
								{u.tipoUnidade === "GERADORA" ? "Geradora" : "Receptora"}
							</span>
						</div>
						<div className="space-y-1 text-xs">
							<div className="flex justify-between text-gray-400">
								<span>
									Custo Bruto
									<InfoTip text="O que a unidade teria pago se não houvesse geração solar — consumo em kWh multiplicado pela tarifa." />
								</span>
								<span>{formatCurrency(u.custoBruto)}</span>
							</div>
							<div className="flex justify-between text-gray-400">
								<span>
									Fatura Líq.
									<InfoTip text="O que a unidade de fato pagou à distribuidora, sem COSIP e sem juros ou multas." />
								</span>
								<span>{formatCurrency(u.faturaLiquida)}</span>
							</div>
							<div className="flex justify-between text-gray-400">
								<span>
									Custo Justo
									<InfoTip text="O que a unidade deveria pagar depois de receber sua parte igual da economia solar." />
								</span>
								<span>{formatCurrency(u.custoJusto)}</span>
							</div>
						</div>
						<div className="flex justify-between items-center border-t border-gray-100 pt-2 text-sm font-semibold">
							<span className="text-xs text-gray-400">
								Transferência
								<InfoTip text="O acerto entre as unidades. Quem pagou mais do que o justo recebe; quem pagou menos, complementa." />
							</span>
							<Transferencia unit={u} />
						</div>
					</div>
				))}
			</div>

			{/* Per-unit table — desktop only */}
			<div className="hidden sm:block overflow-x-auto -mx-1">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-gray-100 text-left text-xs text-gray-400 uppercase tracking-wide">
							<th className="pb-2 pl-1 font-normal">Unidade</th>
							<th className="pb-2 font-normal text-right">
								Custo Bruto
								<InfoTip text="O que a unidade teria pago se não houvesse geração solar — consumo em kWh multiplicado pela tarifa." />
							</th>
							<th className="pb-2 font-normal text-right">
								Fatura Líq.
								<InfoTip text="O que a unidade de fato pagou à distribuidora, sem COSIP e sem juros ou multas." />
							</th>
							<th className="pb-2 font-normal text-right">
								Custo Justo
								<InfoTip text="O que a unidade deveria pagar depois de receber sua parte igual da economia solar." />
							</th>
							<th className="pb-2 pr-1 font-normal text-right">
								Transferência
								<InfoTip text="O acerto entre as unidades. Quem pagou mais do que o justo recebe; quem pagou menos, complementa." />
							</th>
						</tr>
					</thead>
					<tbody>
						{result.extratoUnidades.map((u) => (
							<tr key={u.idUnidade} className="border-b border-gray-50 last:border-0">
								<td className="py-3 pl-1">
									<span className="font-medium text-gray-800">{u.nomeUnidade}</span>
									<span className={`ml-2 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${u.tipoUnidade === "GERADORA" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
										{u.tipoUnidade === "GERADORA" ? "Geradora" : "Receptora"}
									</span>
								</td>
								<td className="py-3 text-right text-gray-500">{formatCurrency(u.custoBruto)}</td>
								<td className="py-3 text-right text-gray-500">{formatCurrency(u.faturaLiquida)}</td>
								<td className="py-3 text-right text-gray-500">{formatCurrency(u.custoJusto)}</td>
								<td className="py-3 pr-1 text-right font-semibold">
									<Transferencia unit={u} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>

			{/* Legend */}
			<div className="flex flex-wrap gap-4 text-xs text-gray-400 pt-1">
				<span className="flex items-center gap-1.5">
					<span className="inline-block w-2 h-2 rounded-full bg-red-400" />
					Paga para outra unidade antes de pagar sua fatura
				</span>
				<span className="flex items-center gap-1.5">
					<span className="inline-block w-2 h-2 rounded-full bg-green-500" />
					Recebe de outra unidade antes de pagar sua fatura
				</span>
			</div>

			{/* Per-unit cards */}
			<div className="border-t border-gray-100 pt-4 space-y-3">
				<p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Extrato por Unidade</p>
				<div className={`grid gap-3 ${result.extratoUnidades.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
					{result.extratoUnidades.map((u) => (
						<div key={u.idUnidade} className="bg-gray-50 rounded-xl p-3 space-y-2">
							<p className="text-xs font-semibold text-gray-700 truncate">{u.nomeUnidade}</p>
							<div className="space-y-1 text-xs">
								{u.cosip > 0 && (
									<div className="flex justify-between text-gray-400">
										<span>
											COSIP
											<InfoTip text="Contribuição de Iluminação Pública. Cobrança municipal fixa, excluída do rateio — cada unidade paga a sua." />
										</span>
										<span>{formatCurrency(u.cosip)}</span>
									</div>
								)}
								<div className="flex justify-between text-gray-500">
									<span>
										Fatura líquida
										<InfoTip text="O valor da fatura sem COSIP e sem juros ou multas. É o que entra no cálculo do rateio." />
									</span>
									<span>{formatCurrency(u.faturaLiquida)}</span>
								</div>
								<div className="flex justify-between text-gray-500">
									<span>
										Custo justo
										<InfoTip text="O que esta unidade deveria pagar com o benefício solar dividido igualmente entre todas." />
									</span>
									<span>{formatCurrency(u.custoJusto)}</span>
								</div>
								<div className={`border-t border-gray-200 pt-1 flex justify-between font-semibold ${u.status === "A_PAGAR" ? "text-red-500" : u.status === "A_RECEBER" ? "text-green-600" : "text-gray-400"}`}>
									<span>{u.status === "A_PAGAR" ? "Pagar" : u.status === "A_RECEBER" ? "Receber" : "Quitado"}</span>
									<span>{u.status !== "NADA" ? formatCurrency(Math.abs(u.valorDeTransferencia)) : "R$\u00a00,00"}</span>
								</div>
							</div>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

function Transferencia({ unit }: { unit: ExtractUnit }) {
	if (unit.status === "A_PAGAR")
		return <span className="text-red-500">Paga {formatCurrency(Math.abs(unit.valorDeTransferencia))}</span>;
	if (unit.status === "A_RECEBER")
		return <span className="text-green-600">Recebe {formatCurrency(unit.valorDeTransferencia)}</span>;
	return <span className="text-gray-300 font-normal">Quitado</span>;
}
