"use client";

import { useEffect, useState } from "react";
import { calcularRateioCota, type CotaKwhResultado } from "@/domain/cotaKwh";
import UnitForm, { type UnitInput } from "@/components/UnitForm";
import type { ParsedBill } from "@/domain/parseEnergyBill";
import ResultTable from "@/components/ResultTable";
import FormulaExplainer from "@/components/FormulaExplainer";
import { formatNumber } from "@/lib/format";
import { lerNumero, numeroCampo } from "@/lib/portal/numero";

const initialUnits: UnitInput[] = [
	{ id: "geradora", name: "Geradora", creditos: "", saldoAnterior: "", cosip: "", multasJuros: "", valorFatura: "" },
	{ id: "2", name: "Unidade 1", creditos: "", saldoAnterior: "", cosip: "", multasJuros: "", valorFatura: "" },
];

const SALDOS_KEY = "rateio-solar:saldos";

type SaldosSalvos = {
	/** Data da leitura que encerrou o ciclo (dd/mm/aaaa), quando conhecida */
	fimCiclo?: string;
	unidades: { nome: string; saldoKwh: number }[];
};

/** Aceita o formato brasileiro: "1.125" é mil cento e vinte e cinco, "0,68" é decimal. */
function parseNum(raw: string) {
	return lerNumero(raw) ?? NaN;
}

/** "15/10/2026" → "16/10/2026" */
function diaSeguinte(data: string): string {
	const [d, m, a] = data.split("/").map(Number);
	const dt = new Date(Date.UTC(a, m - 1, d + 1));
	return dt.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

function lerSaldosSalvos(): SaldosSalvos | null {
	try {
		const raw = localStorage.getItem(SALDOS_KEY);
		return raw ? (JSON.parse(raw) as SaldosSalvos) : null;
	} catch {
		return null;
	}
}

export default function Home() {
	const [units, setUnits] = useState<UnitInput[]>(initialUnits);
	const [result, setResult] = useState<CotaKwhResultado | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [geradoraFieldsExpanded, setGeradoraFieldsExpanded] = useState(false);
	// Geradora / ciclo
	const [geracaoApp, setGeracaoApp] = useState("");
	const [injecaoRede, setInjecaoRede] = useState("");
	const [valorKwh, setValorKwh] = useState("");
	const [saldoDistribuidora, setSaldoDistribuidora] = useState("");
	// Saldo de créditos lido de cada PDF (por unidade); o campo mostra a soma.
	const [saldosPdf, setSaldosPdf] = useState<Record<string, number>>({});
	const [periodo, setPeriodo] = useState<{ ini: string; fim: string; dias?: number } | null>(null);
	const [geradoraPdfStatus, setGeradoraPdfStatus] = useState<"idle" | "loading" | "done" | "warning" | "error">("idle");
	const [pdfWarnings, setPdfWarnings] = useState<string[]>([]);
	const [resetKey, setResetKey] = useState(0);
	const [saldosSalvos, setSaldosSalvos] = useState<SaldosSalvos | null>(null);
	const [saldosSalvosMsg, setSaldosSalvosMsg] = useState<string | null>(null);

	useEffect(() => {
		setSaldosSalvos(lerSaldosSalvos());
	}, []);

	const hasData =
		result !== null ||
		pdfWarnings.length > 0 ||
		geradoraPdfStatus !== "idle" ||
		geracaoApp !== "" ||
		injecaoRede !== "" ||
		valorKwh !== "" ||
		units.some((u) => u.creditos !== "" || u.valorFatura !== "");

	function handleCalculate() {
		setError(null);
		setSaldosSalvosMsg(null);
		try {
			const geracaoNum = parseNum(geracaoApp);
			if (isNaN(geracaoNum) || geracaoNum <= 0)
				throw new Error("Informe a geração do inversor no período (kWh)");
			const injecaoNum = parseNum(injecaoRede);
			if (isNaN(injecaoNum) || injecaoNum < 0) throw new Error("Energia injetada inválida");
			const valorKwhNum = parseNum(valorKwh);
			if (isNaN(valorKwhNum) || valorKwhNum <= 0)
				throw new Error("Informe o valor do kWh de crédito (R$/kWh)");
			if (units.length < 2) throw new Error("Adicione pelo menos uma unidade receptora");

			const saldoDistNum = parseNum(saldoDistribuidora);

			const r = calcularRateioCota({
				geracaoKwh: geracaoNum,
				injecaoKwh: injecaoNum,
				valorKwh: valorKwhNum,
				saldoDistribuidoraKwh: isNaN(saldoDistNum) ? undefined : saldoDistNum,
				unidades: units.map((u, i) => {
					const creditos = parseNum(u.creditos);
					const nome = u.name.trim() || (i === 0 ? "Geradora" : `Unidade ${i}`);
					if (isNaN(creditos) || creditos < 0)
						throw new Error(`Informe os créditos usados (kWh) de "${nome}" — use 0 se não houver`);
					return {
						id: u.id,
						nome,
						tipo: i === 0 ? ("GERADORA" as const) : ("RECEPTORA" as const),
						creditosCompensadosKwh: creditos,
						saldoAnteriorKwh: parseNum(u.saldoAnterior) || 0,
						valorFatura: parseNum(u.valorFatura) || 0,
						cosip: parseNum(u.cosip) || 0,
						multasJuros: parseNum(u.multasJuros) || 0,
					};
				}),
			});
			setResult(r);
		} catch (e) {
			setResult(null);
			const msg =
				e && typeof e === "object" && "issues" in e
					? ((e as { issues: { message: string }[] }).issues[0]?.message ?? "Dados inválidos")
					: e instanceof Error
						? e.message
						: "Erro no cálculo";
			setError(msg);
		}
	}

	function aplicarPdfGeral(data: ParsedBill, origem: string) {
		if (data.saldoCreditosKwh !== undefined) {
			const novos = { ...saldosPdf, [origem]: data.saldoCreditosKwh };
			setSaldosPdf(novos);
			setSaldoDistribuidora(numeroCampo(Object.values(novos).reduce((t, v) => t + v, 0)));
		}
		if (data.tarifaCreditoKwh !== undefined && valorKwh === "") setValorKwh(numeroCampo(data.tarifaCreditoKwh));
		if (data.leituraAnterior && data.leituraAtual)
			setPeriodo({ ini: data.leituraAnterior, fim: data.leituraAtual, dias: data.diasFaturados });
	}

	async function handleGeradoraPdf(file: File) {
		if (file.type !== "application/pdf") {
			setGeradoraPdfStatus("error");
			return;
		}
		setPdfWarnings((prev) => prev.filter((w) => !w.toLowerCase().includes("geradora")));
		setGeradoraPdfStatus("loading");
		const body = new FormData();
		body.append("file", file);
		try {
			const res = await fetch("/api/parse-bill", { method: "POST", body });
			const data = (await res.json()) as ParsedBill & { error?: string };
			if (!res.ok) {
				setGeradoraPdfStatus("error");
				return;
			}
			if (data.energiaInjetada !== undefined) setInjecaoRede(numeroCampo(data.energiaInjetada));
			if (data.energiaGerada !== undefined) setGeracaoApp(numeroCampo(data.energiaGerada));
			setUnits((prev) =>
				prev.map((u, i) =>
					i !== 0
						? u
						: {
							...u,
							name: data.unidadeConsumidora ?? u.name,
							creditos: data.creditosCompensadosKwh !== undefined ? numeroCampo(data.creditosCompensadosKwh) : u.creditos,
							valorFatura: data.valorEnergia !== undefined ? numeroCampo(data.valorEnergia) : u.valorFatura,
							cosip: data.cosip !== undefined ? numeroCampo(data.cosip) : u.cosip,
							multasJuros: data.multasJuros !== undefined ? numeroCampo(data.multasJuros) : u.multasJuros,
						}
				)
			);
			aplicarPdfGeral(data, "geradora");

			if (data.tipoUnidade === "receptora") {
				setPdfWarnings((prev) => [
					...prev,
					"A fatura da Unidade Geradora não indica produção de energia. Verifique se enviou a fatura correta.",
				]);
			}
			setGeradoraPdfStatus(data.confidence < 0.5 ? "warning" : "done");
			setGeradoraFieldsExpanded(true);
		} catch {
			setGeradoraPdfStatus("error");
		}
	}

	function handlePdfParsed(unitId: string, bill: ParsedBill) {
		aplicarPdfGeral(bill, unitId);
		const unitName = units.find((u) => u.id === unitId)?.name || `Unidade ${unitId}`;
		if (bill.tipoUnidade === "geradora" && unitId !== "geradora") {
			const msg = `A fatura de "${unitName}" indica geração de energia própria. Se esta é a unidade geradora, carregue sua fatura na seção acima.`;
			setPdfWarnings((prev) => [...prev.filter((w) => !w.includes(`"${unitName}"`)), msg]);
		} else {
			setPdfWarnings((prev) => prev.filter((w) => !w.includes(`"${unitName}"`)));
		}
	}

	function salvarSaldos() {
		if (!result) return;
		const dados: SaldosSalvos = {
			fimCiclo: periodo?.fim,
			unidades: result.unidades.map((u) => ({ nome: u.nome, saldoKwh: u.saldoFinalKwh })),
		};
		try {
			localStorage.setItem(SALDOS_KEY, JSON.stringify(dados));
			setSaldosSalvos(dados);
			setSaldosSalvosMsg("Saldos salvos neste navegador. No próximo mês, clique em “Aplicar” para preenchê-los.");
		} catch {
			setSaldosSalvosMsg("Não foi possível salvar neste navegador — anote os saldos finais.");
		}
	}

	function aplicarSaldosSalvos() {
		if (!saldosSalvos || mesmoCicloSalvo) return;
		setUnits((prev) =>
			prev.map((u, i) => {
				const porNome = saldosSalvos.unidades.find((s) => s.nome === u.name.trim());
				const s = porNome ?? saldosSalvos.unidades[i];
				return s ? { ...u, saldoAnterior: numeroCampo(s.saldoKwh) } : u;
			})
		);
	}

	function handleReset() {
		setUnits(initialUnits);
		setResult(null);
		setError(null);
		setGeracaoApp("");
		setInjecaoRede("");
		setValorKwh("");
		setSaldoDistribuidora("");
		setSaldosPdf({});
		setPeriodo(null);
		setGeradoraPdfStatus("idle");
		setPdfWarnings([]);
		setSaldosSalvosMsg(null);
		setGeradoraFieldsExpanded(false);
		setResetKey((k) => k + 1);
	}

	const inputGeradoraClass =
		"w-full border border-green-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400 focus:border-transparent";
	const allWarnings = [...pdfWarnings, ...(result?.warnings ?? [])];
	// Os saldos salvos são o resultado do ciclo que terminou em fimCiclo: servem de saldo
	// anterior do ciclo seguinte. Aplicá-los no mesmo ciclo contaria o saldo duas vezes.
	const mesmoCicloSalvo = !!saldosSalvos?.fimCiclo && saldosSalvos.fimCiclo === periodo?.fim;

	return (
		<main className="min-h-screen bg-gray-50 py-10 px-4">
			<div className="max-w-3xl mx-auto space-y-6">
				<header className="text-center space-y-1 pb-2">
					<div className="flex items-center justify-center gap-3">
						<img src="/logo.svg" alt="Rateio Solar" className="w-10 h-10 rounded-xl" />
						<h1 className="text-3xl font-bold text-gray-900 tracking-tight">Rateio Solar</h1>
					</div>
					<p className="text-gray-500 text-sm">
						Divisão justa, em kWh, da energia gerada entre unidades com geração distribuída
					</p>
					<p className="text-sm">
						<a href="/grupos" className="font-medium text-emerald-700 hover:underline">
							Entrar para guardar os ciclos e o saldo de cada casa →
						</a>
					</p>
				</header>

				<section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
					<div className="flex items-center justify-between">
						<h2 className="font-semibold text-gray-800">Rateio por Cota de Geração (kWh)</h2>
						{hasData && (
							<button
								onClick={handleReset}
								className="text-xs text-gray-400 hover:text-gray-700 border border-gray-200 hover:border-gray-300 rounded-lg px-2.5 py-1 transition-colors"
							>
								Limpar tudo
							</button>
						)}
					</div>

					{saldosSalvos && (
						<div className="flex items-center justify-between gap-3 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-xs text-blue-700">
							<span>
								Saldos salvos{saldosSalvos.fimCiclo ? ` (ciclo até ${saldosSalvos.fimCiclo})` : ""}:{" "}
								{saldosSalvos.unidades.map((u) => `${u.nome} ${formatNumber(u.saldoKwh)} kWh`).join(" · ")}
							</span>
							{mesmoCicloSalvo ? (
								<span className="shrink-0 text-blue-500">São deste ciclo — aplique no próximo</span>
							) : (
								<button
									type="button"
									onClick={aplicarSaldosSalvos}
									className="shrink-0 font-medium underline underline-offset-2 hover:text-blue-900"
								>
									Aplicar
								</button>
							)}
						</div>
					)}

					<UnitForm
						key={resetKey}
						units={units}
						onChange={setUnits}
						onPdfParsed={handlePdfParsed}
						overridePdfStatuses={{ geradora: geradoraPdfStatus }}
						pdfInputIdOverrides={{ geradora: "pdf-geradora" }}
					/>

					{/* Unidade Geradora / ciclo */}
					<div className="border border-green-100 rounded-xl overflow-hidden">
						<div className="flex items-center gap-2 px-3 py-2.5 bg-green-50">
							<p className="flex-1 text-xs font-semibold text-green-700 uppercase tracking-wide">
								Geração e ciclo
							</p>
							<input
								type="file"
								accept="application/pdf"
								id="pdf-geradora"
								className="hidden"
								onChange={(e) => {
									const f = e.target.files?.[0];
									if (f) handleGeradoraPdf(f);
									e.target.value = "";
								}}
							/>
							{geradoraPdfStatus === "loading" && (
								<span className="shrink-0 h-10 flex items-center text-xs text-green-600 animate-pulse border border-green-200 rounded-lg px-3 whitespace-nowrap">⏳ Processando...</span>
							)}
							{geradoraPdfStatus === "done" && (
								<label htmlFor="pdf-geradora" className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-green-600 font-medium border border-green-200 bg-green-50 hover:bg-green-100 rounded-lg px-3 transition-colors whitespace-nowrap select-none" title="Clique para trocar o PDF">
									✓ PDF carregado
								</label>
							)}
							{geradoraPdfStatus === "warning" && (
								<label htmlFor="pdf-geradora" className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-amber-600 font-medium border border-amber-200 bg-amber-50 hover:bg-amber-100 rounded-lg px-3 transition-colors whitespace-nowrap select-none" title="Clique para trocar o PDF">
									⚠ Verificar
								</label>
							)}
							{geradoraPdfStatus === "error" && (
								<label htmlFor="pdf-geradora" className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-red-600 border border-red-300 hover:border-red-400 bg-red-50 rounded-lg px-3 transition-colors whitespace-nowrap select-none">
									✗ Erro — tentar novamente
								</label>
							)}
							<button
								type="button"
								onClick={() => setGeradoraFieldsExpanded((v) => !v)}
								className="shrink-0 h-10 w-8 flex items-center justify-center text-green-400 hover:text-green-700 transition-colors"
								aria-label={geradoraFieldsExpanded ? "Ocultar campos" : "Ver campos"}
							>
								<span className="text-sm leading-none">{geradoraFieldsExpanded ? "▴" : "▾"}</span>
							</button>
						</div>

						{periodo && (
							<p className="px-3 py-2 text-xs text-green-800 bg-green-50/60 border-t border-green-100">
								Leituras da fatura: {periodo.ini} → {periodo.fim}
								{periodo.dias ? ` (${periodo.dias} dias)` : ""}. No app do inversor, some a geração de{" "}
								<strong>{diaSeguinte(periodo.ini)}</strong> a <strong>{periodo.fim}</strong> — o dia da leitura
								anterior pertence ao ciclo passado.
							</p>
						)}

						{geradoraFieldsExpanded && (
							<div className="px-3 pb-3 pt-2 border-t border-green-100">
								<div className="grid sm:grid-cols-2 gap-3">
									<div>
										<label className="block text-xs font-medium text-green-700 mb-1">
											Geração do inversor no ciclo (kWh) <span className="text-red-400">*</span>
										</label>
										<input type="text" inputMode="decimal" value={geracaoApp} onChange={(e) => setGeracaoApp(e.target.value)} placeholder="000" className={inputGeradoraClass} />
										<p className="text-xs text-green-600 mt-1">App do inversor — mesmo período das leituras</p>
									</div>
									<div>
										<label className="block text-xs font-medium text-green-700 mb-1">
											Energia injetada na rede (kWh) <span className="text-red-400">*</span>
										</label>
										<input type="text" inputMode="decimal" value={injecaoRede} onChange={(e) => setInjecaoRede(e.target.value)} placeholder="000" className={inputGeradoraClass} />
										<p className="text-xs text-green-600 mt-1">Medidor “Energia injetada” da fatura da geradora</p>
									</div>
									<div>
										<label className="block text-xs font-medium text-green-700 mb-1">
											Valor do kWh de crédito (R$/kWh) <span className="text-red-400">*</span>
										</label>
										<input type="text" inputMode="decimal" value={valorKwh} onChange={(e) => setValorKwh(e.target.value)} placeholder="0,000000" className={inputGeradoraClass} />
										<p className="text-xs text-green-600 mt-1">TE + TUSD compensadas (linhas “EI … G2”). Usado só no acerto.</p>
									</div>
									<div>
										<label className="block text-xs font-medium text-green-700 mb-1">
											Saldo de créditos na distribuidora (kWh)
										</label>
										<input type="text" inputMode="decimal" value={saldoDistribuidora} onChange={(e) => setSaldoDistribuidora(e.target.value)} placeholder="opcional" className={inputGeradoraClass} />
										<p className="text-xs text-green-600 mt-1">Soma do “Saldo de créditos atualizados” das faturas — só para conferência</p>
									</div>
								</div>
							</div>
						)}
					</div>

					{error && (
						<p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
					)}

					{allWarnings.length > 0 && (
						<div className="space-y-1.5">
							{allWarnings.map((w, i) => (
								<p key={i} className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
									⚠ {w}
								</p>
							))}
						</div>
					)}

					<button
						onClick={handleCalculate}
						className="w-full font-semibold py-2.5 px-4 rounded-xl transition-colors bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white"
					>
						Calcular Rateio
					</button>
				</section>

				{result && (
					<section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
						<h2 className="font-semibold text-gray-800">Resultado do Rateio</h2>
						<ResultTable result={result} />
						<div className="border-t border-gray-100 pt-3 flex flex-wrap items-center gap-3">
							<button
								type="button"
								onClick={salvarSaldos}
								className="text-sm text-blue-600 hover:text-blue-800 font-medium border border-blue-200 hover:border-blue-400 rounded-lg px-3 py-1.5 transition-colors"
							>
								Guardar saldos finais para o próximo mês
							</button>
							{saldosSalvosMsg && <span className="text-xs text-gray-500">{saldosSalvosMsg}</span>}
						</div>
					</section>
				)}

				<FormulaExplainer />
			</div>
		</main>
	);
}
