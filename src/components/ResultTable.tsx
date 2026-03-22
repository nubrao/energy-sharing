import { type CalculationResult } from "@/domain/rateio";
import { formatCurrency, formatNumber } from "@/lib/format";

type Props = {
	result: CalculationResult;
};

export default function ResultTable({ result }: Props) {
	return (
		<div className="space-y-5">
			{/* Summary cards */}
			<div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 uppercase tracking-wide">
						Consumo Total
					</p>
					<p className="text-lg font-bold text-blue-800 mt-1">
						{formatNumber(result.totalConsumo)} kWh
					</p>
				</div>
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 uppercase tracking-wide">
						Custo Total
					</p>
					<p className="text-lg font-bold text-blue-800 mt-1">
						{formatCurrency(result.totalCusto)}
					</p>
				</div>
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 uppercase tracking-wide">
						Custo / kWh
					</p>
					<p className="text-lg font-bold text-blue-800 mt-1">
						R$&nbsp;{formatNumber(result.custoKwh, 4)}
					</p>
				</div>
				<div className="bg-green-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-green-600 uppercase tracking-wide">
						Custo da Cota
					</p>
					<p className="text-lg font-bold text-green-800 mt-1">
						{formatCurrency(result.cotaKwh)}
					</p>
				</div>
			</div>

			{/* Results table */}
			<div className="overflow-x-auto -mx-1">
				<table className="w-full text-sm">
					<thead>
						<tr className="border-b border-gray-100 text-left text-xs text-gray-400 uppercase tracking-wide">
							<th className="pb-2 pl-1 font-medium">Unidade</th>
							<th className="pb-2 font-medium text-right">Consumo</th>
							<th className="pb-2 font-medium text-right hidden sm:table-cell">Cota</th>
							<th className="pb-2 font-medium text-right">Excedente</th>
							<th className="pb-2 font-medium text-right hidden sm:table-cell">Cobrado</th>
							<th className="pb-2 font-medium text-right hidden sm:table-cell">Custo Justo</th>
							<th className="pb-2 pr-1 font-medium text-right">Compensação</th>
						</tr>
					</thead>
					<tbody>
						{result.results.map((row) => (
							<tr
								key={row.unitId}
								className="border-b border-gray-50 last:border-0"
							>
								<td className="py-3 pl-1 font-medium text-gray-800">
									{row.name}
								</td>
								<td className="py-3 text-right text-gray-500">
									{formatNumber(row.consumo)} kWh
								</td>
								<td className="py-3 text-right text-gray-500 hidden sm:table-cell">
									{formatNumber(row.cota)} kWh
								</td>
								<td className="py-3 text-right">
									<Excedente value={row.excedente} />
								</td>
								<td className="py-3 text-right text-gray-500 hidden sm:table-cell">
									{formatCurrency(row.valorCobrado)}
								</td>
								<td className="py-3 text-right text-gray-500 hidden sm:table-cell">
									{formatCurrency(row.custoJusto)}
								</td>
								<td className="py-3 pr-1 text-right font-semibold">
									<Compensacao value={row.compensacao} />
								</td>
							</tr>
						))}
					</tbody>
					<tfoot>
						<tr className="border-t-2 border-gray-100 text-xs text-gray-400">
							<td className="pt-3 pl-1 font-semibold text-gray-500 uppercase tracking-wide">Total</td>
							<td className="pt-3 text-right font-medium text-gray-500">{formatNumber(result.totalConsumo)} kWh</td>
							<td className="pt-3 text-right hidden sm:table-cell">—</td>
							<td className="pt-3 text-right">—</td>
							<td className="pt-3 text-right font-medium text-gray-500 hidden sm:table-cell">{formatCurrency(result.results.reduce((s, r) => s + r.valorCobrado, 0))}</td>
							<td className="pt-3 text-right font-medium text-gray-500 hidden sm:table-cell">{formatCurrency(result.totalCusto)}</td>
							<td className="pt-3 pr-1 text-right font-medium text-gray-400">R$&nbsp;0,00</td>
						</tr>
					</tfoot>
				</table>
			</div>

			{/* Legend */}
			<div className="flex flex-wrap gap-4 text-xs text-gray-400 pt-1">
				<span className="flex items-center gap-1.5">
					<span className="inline-block w-2 h-2 rounded-full bg-red-400" />
					Custo justo maior que o cobrado — deve ressarcir
				</span>
				<span className="flex items-center gap-1.5">
					<span className="inline-block w-2 h-2 rounded-full bg-green-500" />
					Custo justo menor que o cobrado — deve receber de volta
				</span>
			</div>
			{/* Per-unit bill projection */}
			<div className="border-t border-gray-100 pt-4 space-y-3">
				<p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
					Projeção por Fatura
				</p>
				<div className={`grid gap-3 ${result.results.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3"}`}>
					{result.results.map((row) => {
						const valorFinal = row.custoJusto;
						const temDados = row.valorCobrado > 0;
						return (
							<div key={row.unitId} className="bg-gray-50 rounded-xl p-3 space-y-2">
								<p className="text-xs font-semibold text-gray-700 truncate">{row.name}</p>
								<div className="space-y-1 text-xs">
									{temDados ? (
										<>
											<div className="flex justify-between text-gray-500">
												<span>Cobrado</span>
												<span>{formatCurrency(row.valorCobrado)}</span>
											</div>
											<div className={`flex justify-between font-medium ${row.compensacao > 0.005 ? "text-red-500" : row.compensacao < -0.005 ? "text-green-600" : "text-gray-400"}`}>
												<span>Ajuste</span>
												<span>{row.compensacao >= 0 ? "+" : ""}{formatCurrency(row.compensacao)}</span>
											</div>
											<div className="border-t border-gray-200 pt-1 flex justify-between font-semibold text-gray-800">
												<span>Efetivo</span>
												<span className={valorFinal < -0.005 ? "text-green-600" : ""}>{formatCurrency(valorFinal)}</span>
											</div>
										</>
									) : (
										<>
											<div className={`flex justify-between font-medium ${row.custoJusto > 0.005 ? "text-red-500" : row.custoJusto < -0.005 ? "text-green-600" : "text-gray-400"}`}>
												<span>Custo justo</span>
												<span>{formatCurrency(row.custoJusto)}</span>
											</div>
											<p className="text-gray-300 text-[10px] leading-tight">Informe o valor cobrado para ver o acerto</p>
										</>
									)}
								</div>
							</div>
						);
					})}
				</div>
			</div>		</div>
	);
}

function Excedente({ value }: { value: number }) {
	if (value > 0.005)
		return <span className="text-red-500 font-medium">+{formatNumber(value)} kWh</span>;
	if (value < -0.005)
		return <span className="text-green-600 font-medium">{formatNumber(value)} kWh</span>;
	return <span className="text-gray-300">0 kWh</span>;
}

function Compensacao({ value }: { value: number }) {
	if (value > 0.005)
		return <span className="text-red-500">Deve {formatCurrency(value)}</span>;
	if (value < -0.005)
		return <span className="text-green-600">Recebe {formatCurrency(Math.abs(value))}</span>;
	return <span className="text-gray-300 font-normal">Quitado</span>;
}
