import { type EnergySharingResult, type ExtractUnit } from "@/lib/energy-engine";
import { formatCurrency, formatNumber } from "@/lib/format";

type Props = {
	result: EnergySharingResult;
};

export default function ResultTable({ result }: Props) {
	return (
		<div className="space-y-5">
			{/* Fallback warning */}
			{result.usedFallback && (
				<div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-700">
					⚠ Autoconsumo estimado por fallback (15% da injeção) — possível dessincronismo entre app do inversor e fatura.
				</div>
			)}

			{/* Summary cards */}
			<div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 uppercase tracking-wide">Autoconsumo</p>
					<p className="text-lg font-bold text-blue-800 mt-1">{formatNumber(result.autoconsumo)} kWh</p>
				</div>
				<div className="bg-green-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-green-600 uppercase tracking-wide">Economia Total</p>
					<p className="text-lg font-bold text-green-800 mt-1">{formatCurrency(result.economiaTotal)}</p>
				</div>
				<div className="bg-green-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-green-600 uppercase tracking-wide">Benefício / Unidade</p>
					<p className="text-lg font-bold text-green-800 mt-1">{formatCurrency(result.beneficioPorUnidade)}</p>
				</div>
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 uppercase tracking-wide">Total Pago</p>
					<p className="text-lg font-bold text-blue-800 mt-1">{formatCurrency(result.pagamentoRealTotal)}</p>
				</div>
			</div>

			{/* Per-unit table */}
			<div className="overflow-x-auto -mx-1">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-gray-100 text-left text-xs text-gray-400 uppercase tracking-wide">
							<th className="pb-2 pl-1 font-medium">Unidade</th>
							<th className="pb-2 font-medium text-right hidden sm:table-cell">Custo Bruto</th>
							<th className="pb-2 font-medium text-right hidden sm:table-cell">Fatura Líq.</th>
							<th className="pb-2 font-medium text-right hidden sm:table-cell">Custo Justo</th>
							<th className="pb-2 pr-1 font-medium text-right">Transferência</th>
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
								<td className="py-3 text-right text-gray-500 hidden sm:table-cell">{formatCurrency(u.custoBruto)}</td>
								<td className="py-3 text-right text-gray-500 hidden sm:table-cell">{formatCurrency(u.faturaLiquida)}</td>
								<td className="py-3 text-right text-gray-500 hidden sm:table-cell">{formatCurrency(u.custoJusto)}</td>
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
					A_PAGAR — deve transferir para a outra parte
				</span>
				<span className="flex items-center gap-1.5">
					<span className="inline-block w-2 h-2 rounded-full bg-green-500" />
					A_RECEBER — deve receber da outra parte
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
										<span>COSIP</span>
										<span>{formatCurrency(u.cosip)}</span>
									</div>
								)}
								<div className="flex justify-between text-gray-500">
									<span>Fatura líquida</span>
									<span>{formatCurrency(u.faturaLiquida)}</span>
								</div>
								<div className="flex justify-between text-gray-500">
									<span>Custo justo</span>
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
