"use client";

import { useActionState, useRef, useState } from "react";
import { salvarFatura, type Estado } from "@/app/grupos/actions";
import type { ParsedBill } from "@/domain/parseEnergyBill";
import { dataISO, dataBR } from "@/lib/portal/numero";

type Campos = {
	consumo_kwh: string;
	injecao_kwh: string;
	creditos_compensados_kwh: string;
	tarifa_credito_kwh: string;
	energia_faturada_kwh: string;
	valor_fatura: string;
	cosip: string;
	multas_juros: string;
	credito_saldo_kwh: string;
	leitura_anterior: string;
	leitura_atual: string;
};

type Props = {
	grupoId: string;
	cicloId: string;
	unidade: { id: string; apelido: string; tipo: "GERADORA" | "RECEPTORA"; numero_uc: string | null };
	inicial: Campos;
	periodo: { anterior: string; atual: string };
	bloqueado: boolean;
	temFatura: boolean;
};

const ROTULOS: [keyof Campos, string, boolean][] = [
	["consumo_kwh", "Consumo (kWh)", false],
	["injecao_kwh", "Energia injetada (kWh)", true],
	["creditos_compensados_kwh", "Créditos compensados (kWh)", false],
	["tarifa_credito_kwh", "Valor do kWh de crédito (R$)", false],
	["energia_faturada_kwh", "Energia faturada (kWh)", false],
	["valor_fatura", "Valor da fatura (R$)", false],
	["cosip", "COSIP / iluminação (R$)", false],
	["multas_juros", "Multas e juros (R$)", false],
	["credito_saldo_kwh", "Saldo de créditos na Celesc (kWh)", false],
];

const txt = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));
const soDigitos = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

export default function FormFatura({ grupoId, cicloId, unidade, inicial, periodo, bloqueado, temFatura }: Props) {
	const [campos, setCampos] = useState<Campos>(inicial);
	const [editado, setEditado] = useState(false);
	const [confianca, setConfianca] = useState<number | null>(null);
	const [creditoAnterior, setCreditoAnterior] = useState<number | null>(null);
	const [avisosPdf, setAvisosPdf] = useState<string[]>([]);
	const [lendo, setLendo] = useState(false);
	const arquivo = useRef<HTMLInputElement>(null);
	const [estado, executar, pendente] = useActionState<Estado, FormData>(salvarFatura, null);
	const geradora = unidade.tipo === "GERADORA";

	function mudar(campo: keyof Campos, valor: string) {
		setCampos((c) => ({ ...c, [campo]: valor }));
		setEditado(true);
	}

	async function importarPdf(file: File) {
		setLendo(true);
		setAvisosPdf([]);
		try {
			const fd = new FormData();
			fd.append("file", file);
			const resp = await fetch("/api/parse-bill", { method: "POST", body: fd });
			const json = await resp.json();
			if (!resp.ok) {
				setAvisosPdf([json.error ?? "Não foi possível ler o PDF."]);
				return;
			}
			const b = json as ParsedBill;
			const avisos: string[] = [];
			if (b.tipoUnidade === "geradora" && !geradora) avisos.push("Esta fatura parece ser de uma unidade geradora.");
			if (b.tipoUnidade === "receptora" && geradora) avisos.push("Esta fatura não parece ser da unidade geradora.");
			if (unidade.numero_uc && b.unidadeConsumidora && soDigitos(b.unidadeConsumidora) !== soDigitos(unidade.numero_uc))
				avisos.push(`A UC da fatura (${b.unidadeConsumidora}) é diferente da cadastrada (${unidade.numero_uc}).`);
			const atual = dataISO(b.leituraAtual);
			if (atual && (atual <= periodo.anterior || atual > periodo.atual))
				avisos.push(
					`A leitura atual da fatura (${b.leituraAtual}) fica fora deste ciclo (${dataBR(periodo.anterior)} → ${dataBR(periodo.atual)}).`,
				);
			setCampos((c) => ({
				...c,
				consumo_kwh: txt(b.consumoKwh) || c.consumo_kwh,
				injecao_kwh: geradora ? txt(b.energiaInjetada) || c.injecao_kwh : c.injecao_kwh,
				creditos_compensados_kwh: txt(b.creditosCompensadosKwh) || c.creditos_compensados_kwh,
				tarifa_credito_kwh: txt(b.tarifaCreditoKwh) || c.tarifa_credito_kwh,
				valor_fatura: txt(b.valorEnergia) || c.valor_fatura,
				cosip: txt(b.cosip) || c.cosip,
				multas_juros: txt(b.multasJuros) || c.multas_juros,
				credito_saldo_kwh: txt(b.saldoCreditosKwh) || c.credito_saldo_kwh,
				leitura_anterior: dataISO(b.leituraAnterior) ?? c.leitura_anterior,
				leitura_atual: atual ?? c.leitura_atual,
			}));
			setConfianca(b.confidence);
			setCreditoAnterior(b.saldoCreditosAnteriorKwh ?? null);
			setEditado(false);
			if (b.confidence < 1) avisos.push("Alguns campos não foram encontrados no PDF: confira antes de salvar.");
			setAvisosPdf(avisos);
		} catch {
			setAvisosPdf(["Não foi possível enviar o PDF. Tente de novo."]);
		} finally {
			setLendo(false);
			if (arquivo.current) arquivo.current.value = "";
		}
	}

	return (
		<form action={executar} className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
			<input type="hidden" name="grupo_id" value={grupoId} />
			<input type="hidden" name="ciclo_id" value={cicloId} />
			<input type="hidden" name="unidade_id" value={unidade.id} />
			<input type="hidden" name="editado_manualmente" value={String(editado)} />
			{confianca !== null && <input type="hidden" name="confianca" value={String(confianca)} />}
			{creditoAnterior !== null && <input type="hidden" name="credito_anterior_kwh" value={String(creditoAnterior)} />}

			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="font-semibold text-gray-900">
					{unidade.apelido} <span className="text-sm font-normal text-gray-500">· {geradora ? "Geradora" : "Receptora"}</span>
				</h3>
				<span className={`text-xs font-medium ${temFatura ? "text-emerald-700" : "text-amber-700"}`}>
					{temFatura ? "Fatura salva" : "Sem fatura"}
				</span>
			</div>

			{!bloqueado && (
				<label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100">
					<input
						ref={arquivo}
						type="file"
						accept="application/pdf"
						className="sr-only"
						disabled={lendo}
						onChange={(e) => e.target.files?.[0] && importarPdf(e.target.files[0])}
					/>
					{lendo ? "Lendo PDF…" : "Preencher com o PDF da fatura"}
				</label>
			)}
			<p className="mt-1 text-xs text-gray-500">O PDF é lido e descartado: guardamos só os números abaixo.</p>
			{avisosPdf.length > 0 && (
				<ul className="mt-2 list-disc space-y-1 rounded-lg bg-amber-50 p-3 pl-6 text-sm text-amber-900">
					{avisosPdf.map((a) => (
						<li key={a}>{a}</li>
					))}
				</ul>
			)}

			<fieldset disabled={bloqueado} className="mt-4 grid gap-3 sm:grid-cols-4">
				{ROTULOS.filter(([, , soGeradora]) => geradora || !soGeradora).map(([nome, rotulo]) => (
					<label key={nome} className="block">
						<span className="mb-1 block text-xs font-medium text-gray-700">{rotulo}</span>
						<input
							name={nome}
							inputMode="decimal"
							value={campos[nome]}
							onChange={(e) => mudar(nome, e.target.value)}
							className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-gray-100"
						/>
					</label>
				))}
				{(["leitura_anterior", "leitura_atual"] as const).map((nome) => (
					<label key={nome} className="block">
						<span className="mb-1 block text-xs font-medium text-gray-700">
							{nome === "leitura_anterior" ? "Leitura anterior" : "Leitura atual"}
						</span>
						<input
							type="date"
							name={nome}
							value={campos[nome]}
							onChange={(e) => mudar(nome, e.target.value)}
							className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-gray-100"
						/>
					</label>
				))}
			</fieldset>

			{!bloqueado && (
				<div className="mt-3 flex flex-wrap items-center gap-3">
					<button
						type="submit"
						disabled={pendente || lendo}
						className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
					>
						{pendente ? "Salvando…" : "Salvar fatura"}
					</button>
					{estado && (
						<p role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-emerald-700" : "text-red-700"}`}>
							{estado.mensagem}
						</p>
					)}
				</div>
			)}
		</form>
	);
}
