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
					<p className="text-xs font-medium text-blue-500 tracking-wide">Autoconsumo</p>
					<p className="text-lg font-bold text-blue-800 mt-1">{formatNumber(result.autoconsumo)} kWh</p>
					<p className="text-[10px] text-blue-400 mt-1 leading-tight">energia gerada e usada antes de ir pra rede</p>
				</div>
				<div className="bg-green-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-green-600 tracking-wide">Economia Total</p>
					<p className="text-lg font-bold text-green-800 mt-1">{formatCurrency(result.economiaTotal)}</p>
					<p className="text-[10px] text-green-500 mt-1 leading-tight">quanto o grupo economizou com a geração solar</p>
				</div>
				<div className="bg-green-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-green-600 tracking-wide">Benefício / Unidade</p>
					<p className="text-lg font-bold text-green-800 mt-1">{formatCurrency(result.beneficioPorUnidade)}</p>
					<p className="text-[10px] text-green-500 mt-1 leading-tight">a parte da economia que cabe a cada unidade</p>
				</div>
				<div className="bg-blue-50 rounded-xl p-3 text-center">
					<p className="text-xs font-medium text-blue-500 tracking-wide">Total Pago</p>
					<p className="text-lg font-bold text-blue-800 mt-1">{formatCurrency(result.pagamentoRealTotal)}</p>
					<p className="text-[10px] text-blue-400 mt-1 leading-tight">soma das faturas líquidas de todas as unidades</p>
				</div>
			</div>

			{/* Per-unit cards — unified for mobile and desktop */}
			<div className={`grid gap-3 ${result.extratoUnidades.length <= 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}`}>
				{result.extratoUnidades.map((u) => (
					<div key={u.idUnidade} className="border border-gray-100 rounded-xl overflow-hidden">
						{/* Card header: name + badge + transfer */}
						<div className="px-4 py-3 bg-gray-50 flex items-center justify-between gap-2 flex-wrap">
							<div className="flex items-center gap-2 min-w-0">
								<span className="font-semibold text-gray-800 text-sm truncate">{u.nomeUnidade}</span>
								<span className={`shrink-0 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${u.tipoUnidade === "GERADORA" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
									{u.tipoUnidade === "GERADORA" ? "Geradora" : "Receptora"}
								</span>
							</div>
							<Transferencia unit={u} />
						</div>

						{/* Card body: 3-col data grid */}
						<div className="grid grid-cols-3 divide-x divide-gray-50 border-t border-gray-100">
							<div className="px-3 py-2.5">
								<p className="text-[10px] text-gray-400 tracking-wide leading-tight">
									C. Bruto
									<InfoTip text="O que a unidade teria pago se não houvesse geração solar; consumo em kWh multiplicado pela tarifa." />
								</p>
								<p className="text-sm text-gray-600 mt-1">{formatCurrency(u.custoBruto)}</p>
							</div>
							<div className="px-3 py-2.5">
								<p className="text-[10px] text-gray-400 tracking-wide leading-tight">
									Fatura Líq.
									<InfoTip text="O que a unidade de fato pagou à distribuidora, sem COSIP e sem juros ou multas." />
								</p>
								<p className="text-sm text-gray-600 mt-1">{formatCurrency(u.faturaLiquida)}</p>
								{u.cosip > 0 && (
									<p className="text-[10px] text-gray-400 mt-0.5">
										+ COSIP
										<InfoTip text="Contribuição de Iluminação Pública. Cobrança municipal fixa, excluída do rateio; cada unidade paga a sua." />
										{" "}{formatCurrency(u.cosip)}
									</p>
								)}							{u.multasJuros > 0 && (
									<p className="text-[10px] text-gray-400 mt-0.5">
										+ Multas/Juros
										<InfoTip text="Multas, juros e correção monetária. Excluídos do rateio; cada unidade paga os seus." />
										{" "}{formatCurrency(u.multasJuros)}
									</p>
								)}							</div>
							<div className="px-3 py-2.5">
								<p className="text-[10px] text-gray-400 tracking-wide leading-tight">
									C. Justo
									<InfoTip text="O que a unidade deveria pagar depois de receber sua parte igual da economia solar." />
								</p>
								<p className="text-sm text-gray-600 mt-1">{formatCurrency(u.custoJusto)}</p>
							</div>
						</div>
					</div>
				))}
			</div>

			{/* Legend */}
			<div className="flex flex-wrap gap-4 text-xs text-gray-400">
				<span className="flex items-center gap-1.5">
					<span className="inline-block w-2 h-2 rounded-full bg-red-400" />
					Paga para outra unidade antes de pagar sua fatura
				</span>
				<span className="flex items-center gap-1.5">
					<span className="inline-block w-2 h-2 rounded-full bg-green-500" />
					Recebe de outra unidade antes de pagar sua fatura
				</span>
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
