import type { CotaKwhResultado, UnidadeCotaResultado } from "@/domain/cotaKwh";
import { formatCurrency, formatNumber } from "@/lib/format";

type Props = {
	result: CotaKwhResultado;
};

function kwh(v: number) {
	return `${formatNumber(v)} kWh`;
}

export default function ResultTable({ result }: Props) {
	return (
		<div className="space-y-5">
			{/* Resumo */}
			<div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
				<Resumo titulo="Geração" valor={kwh(result.geracaoKwh)} nota="total do inversor no ciclo" cor="green" />
				<Resumo titulo="Autoconsumo" valor={kwh(result.autoconsumoKwh)} nota="usado direto na geradora" cor="blue" />
				<Resumo titulo="Uso solar" valor={kwh(result.usoSolarTotalKwh)} nota="autoconsumo + créditos usados" cor="blue" />
				<Resumo titulo="Sobra do mês" valor={kwh(result.sobraMesKwh)} nota="foi para o banco de créditos" cor="green" />
			</div>

			{/* Acerto */}
			<div className="rounded-xl border border-purple-100 bg-purple-50 px-4 py-3 text-sm">
				<p className="text-[10px] font-semibold text-purple-400 uppercase tracking-wide mb-1">Acerto entre as casas</p>
				{result.transferencias.length === 0 ? (
					<p className="text-purple-800">
						Nenhum acerto este mês — cada casa usou menos que a sua cota. <strong>Cada uma paga a própria fatura.</strong>
					</p>
				) : (
					<ul className="space-y-1">
						{result.transferencias.map((t, i) => (
							<li key={i} className="text-purple-800">
								<strong>{t.deNome}</strong> paga <strong>{formatCurrency(t.valor)}</strong> para <strong>{t.paraNome}</strong>
								<span className="text-purple-500"> ({formatNumber(t.kwh)} kWh × {formatCurrency(result.valorKwh)})</span>
							</li>
						))}
					</ul>
				)}
			</div>

			{/* Por unidade */}
			<div className={`grid gap-3 ${result.unidades.length <= 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}`}>
				{result.unidades.map((u) => (
					<CartaoUnidade key={u.id} u={u} />
				))}
			</div>

			<p className="text-xs text-gray-400">
				Saldo total no banco: <strong className="text-gray-600">{kwh(result.saldoTotalKwh)}</strong>. Os créditos ficam
				guardados na distribuidora por 60 meses; o saldo de cada casa diz de quem eles são.
			</p>
		</div>
	);
}

function Resumo({ titulo, valor, nota, cor }: { titulo: string; valor: string; nota: string; cor: "green" | "blue" }) {
	const c = cor === "green" ? "bg-green-50 text-green-800" : "bg-blue-50 text-blue-800";
	return (
		<div className={`${c} rounded-xl p-3 text-center`}>
			<p className="text-xs font-medium opacity-70 tracking-wide">{titulo}</p>
			<p className="text-lg font-bold mt-1">{valor}</p>
			<p className="text-[10px] opacity-60 mt-1 leading-tight">{nota}</p>
		</div>
	);
}

function Linha({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
	return (
		<div className="flex justify-between gap-2 text-xs">
			<span className="text-gray-400">{rotulo}</span>
			<span className={destaque ? "font-semibold text-gray-800" : "text-gray-600"}>{valor}</span>
		</div>
	);
}

function CartaoUnidade({ u }: { u: UnidadeCotaResultado }) {
	return (
		<div className="border border-gray-100 rounded-xl overflow-hidden">
			<div className="px-4 py-3 bg-gray-50 flex items-center justify-between gap-2 flex-wrap">
				<div className="flex items-center gap-2 min-w-0">
					<span className="font-semibold text-gray-800 text-sm truncate">{u.nome}</span>
					<span className={`shrink-0 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${u.tipo === "GERADORA" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
						{u.tipo === "GERADORA" ? "Geradora" : "Receptora"}
					</span>
				</div>
				{u.status === "A_PAGAR" && <span className="text-sm text-red-500">Paga {formatCurrency(-u.transferenciaLiquida)}</span>}
				{u.status === "A_RECEBER" && <span className="text-sm text-green-600">Recebe {formatCurrency(u.transferenciaLiquida)}</span>}
				{u.status === "NADA" && <span className="text-sm text-gray-300">Sem acerto</span>}
			</div>
			<div className="px-4 py-3 space-y-1.5 border-t border-gray-100">
				<Linha rotulo={`Cota (${formatNumber(u.percentualCota, 0)}%)`} valor={kwh(u.cotaKwh)} />
				{u.tipo === "GERADORA" && <Linha rotulo="Autoconsumo" valor={kwh(u.autoconsumoKwh)} />}
				<Linha rotulo="Créditos usados na fatura" valor={kwh(u.creditosCompensadosKwh)} />
				<Linha rotulo="Uso solar total" valor={kwh(u.usoSolarKwh)} destaque />
				<Linha rotulo="Cota − uso" valor={`${u.saldoMesKwh >= 0 ? "+" : ""}${kwh(u.saldoMesKwh)}`} />
				<div className="border-t border-gray-50 my-1" />
				<Linha rotulo="Saldo anterior" valor={kwh(u.saldoAnteriorKwh)} />
				{u.kwhComprados > 0 && <Linha rotulo="Comprou de outra casa" valor={`+${kwh(u.kwhComprados)}`} />}
				{u.kwhVendidos > 0 && <Linha rotulo="Vendeu para outra casa" valor={`−${kwh(u.kwhVendidos)}`} />}
				<Linha rotulo="Saldo final" valor={kwh(u.saldoFinalKwh)} destaque />
				<div className="border-t border-gray-50 my-1" />
				<Linha rotulo="Fatura da distribuidora" valor={formatCurrency(u.valorFatura)} />
				<Linha rotulo="Custo do mês (fatura ± acerto)" valor={formatCurrency(u.custoFinal)} destaque />
			</div>
		</div>
	);
}
