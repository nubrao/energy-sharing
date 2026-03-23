"use client";

import { useState } from "react";
import { calculateEnergySharing, type EnergySharingResult, EnergyDataSchema } from "@/lib/energy-engine";
import UnitForm, { type UnitInput } from "@/components/UnitForm";
import type { ParsedBill } from "@/domain/parseEnergyBill";
import ResultTable from "@/components/ResultTable";
import FormulaExplainer from "@/components/FormulaExplainer";

const initialUnits: UnitInput[] = [
	{ id: "geradora", name: "Geradora", consumoBruto: "", cosip: "", valorFatura: "" },
	{ id: "2", name: "Unidade 1", consumoBruto: "", cosip: "", valorFatura: "" },
];

function parseNum(raw: string) {
	return parseFloat(raw.replace(",", "."));
}

export default function Home() {
	const [units, setUnits] = useState<UnitInput[]>(initialUnits);
	const [result, setResult] = useState<EnergySharingResult | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [showDetails, setShowDetails] = useState(false);
	const [geradoraFieldsExpanded, setGeradoraFieldsExpanded] = useState(false);
	// Geradora
	const [geracaoApp, setGeracaoApp] = useState("");
	const [injecaoRede, setInjecaoRede] = useState("");
	const [precoKwh, setPrecoKwh] = useState("");
	const [geradoraPdfStatus, setGeradoraPdfStatus] = useState<"idle" | "loading" | "done" | "warning" | "error">("idle");
	const [pdfWarnings, setPdfWarnings] = useState<string[]>([]);
	const [calcWarnings, setCalcWarnings] = useState<string[]>([]);
	const [resetKey, setResetKey] = useState(0);

	const hasData =
		result !== null ||
		pdfWarnings.length > 0 ||
		calcWarnings.length > 0 ||
		geradoraPdfStatus !== "idle" ||
		geracaoApp !== "" ||
		injecaoRede !== "" ||
		precoKwh !== "" ||
		units.some((u) => u.consumoBruto !== "" || u.valorFatura !== "");

	function handleCalculate() {
		setError(null);
		setCalcWarnings([]);

		try {
			const geracaoAppNum = parseNum(geracaoApp);
			if (isNaN(geracaoAppNum) || geracaoAppNum <= 0)
				throw new Error("Informe a geração total do inversor (kWh)");

			const precoKwhNum = parseNum(precoKwh);
			if (isNaN(precoKwhNum) || precoKwhNum <= 0)
				throw new Error("Informe a tarifa de energia (R$/kWh)");

			if (units.length < 2)
				throw new Error("Adicione pelo menos uma unidade receptora");

			const geradoraUnit = units[0];
			const consumoRedeNum = parseNum(geradoraUnit.consumoBruto);
			if (isNaN(consumoRedeNum) || consumoRedeNum < 0)
				throw new Error("Consumo da rede da geradora inválido");

			const injecaoRedeNum = parseNum(injecaoRede);
			if (isNaN(injecaoRedeNum) || injecaoRedeNum < 0)
				throw new Error("Energia injetada inválida");

			const valorFaturaGNum = parseNum(geradoraUnit.valorFatura) || 0;

			const today = new Date().toISOString();
			const parsed = EnergyDataSchema.safeParse({
				inicioCiclo: today,
				fimCiclo: today,
				inicioGeracao: today,
				configuracaoRateio: "IGUALITARIO",
				geracaoApp: geracaoAppNum,
				precoKwh: precoKwhNum,
				unidadeGeradora: {
					id: geradoraUnit.id,
					nome: geradoraUnit.name || "Geradora",
					consumoRede: consumoRedeNum,
					injecaoRede: injecaoRedeNum,
					valorFatura: valorFaturaGNum,
					cosip: parseNum(geradoraUnit.cosip) || 0,
				},
				unidadesReceptoras: units.slice(1).map((u, i) => {
					const consumoBrutoNum = parseNum(u.consumoBruto);
					if (isNaN(consumoBrutoNum) || consumoBrutoNum < 0)
						throw new Error(`Consumo inválido em "${u.name || `Unidade ${i + 1}`}"`);
					return {
						id: u.id,
						nome: u.name.trim() || `Unidade ${u.id}`,
						consumoBruto: consumoBrutoNum,
						cosip: parseNum(u.cosip) || 0,
						valorFatura: parseNum(u.valorFatura) || 0,
					};
				}),
			});

			if (!parsed.success) {
				throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
			}

			const rateioResult = calculateEnergySharing(parsed.data);
			setResult(rateioResult);
			if (rateioResult.usedFallback) {
				setCalcWarnings(["Autoconsumo estimado por fallback (15% da injeção) — verifique dessincronismo entre o app do inversor e a fatura."]);
			}
		} catch (e) {
			setResult(null);
			setError(e instanceof Error ? e.message : "Erro no cálculo");
		}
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
			if (data.energiaInjetada !== undefined) setInjecaoRede(String(data.energiaInjetada));
			if (data.energiaGerada !== undefined) setGeracaoApp(String(data.energiaGerada));
			else if (data.energiaInjetada !== undefined) setGeracaoApp(String(data.energiaInjetada));
			setUnits(prev => prev.map((u, i) => {
				if (i !== 0) return u;
				return {
					...u,
					name: data.unidadeConsumidora ?? u.name,
					consumoBruto: data.consumoKwh !== undefined ? String(data.consumoKwh) : u.consumoBruto,
					valorFatura: data.valorEnergia !== undefined ? String(data.valorEnergia) : u.valorFatura,
					cosip: data.cosip !== undefined ? String(data.cosip) : u.cosip,
				};
			}));

			if (data.precoKwh !== undefined && precoKwh === "") setPrecoKwh(String(data.precoKwh));

			if (data.tipoUnidade === "receptora") {
				setPdfWarnings((prev) => [
					...prev,
					"A fatura da Unidade Geradora não indica produção de energia. Verifique se enviou a fatura correta.",
				]);
			}

			setGeradoraPdfStatus(data.confidence < 0.5 ? "warning" : "done");
			// Auto-expand geradora fields after PDF is loaded
			setGeradoraFieldsExpanded(true);
		} catch {
			setGeradoraPdfStatus("error");
		}
	}

	function handlePdfParsed(unitId: string, bill: ParsedBill) {
		setUnits(prev => prev.map(u => {
			if (u.id !== unitId) return u;
			return {
				...u,
				name: bill.unidadeConsumidora ?? u.name,
				consumoBruto: bill.consumoKwh !== undefined ? String(bill.consumoKwh) : u.consumoBruto,
				valorFatura: bill.valorEnergia !== undefined ? String(bill.valorEnergia) : u.valorFatura,
				cosip: bill.cosip !== undefined ? String(bill.cosip) : u.cosip,
			};
		}));
		// Auto-fill tarifa from receptora bills (skip geradora unit — its valorEnergia is post-solar-offset)
		if (unitId !== "geradora" && bill.tipoUnidade === "receptora" && precoKwh === "") {
			if (bill.precoKwh !== undefined) {
				setPrecoKwh(String(bill.precoKwh));
			}
		}
		if (bill.tipoUnidade === "geradora" && unitId !== "geradora") {
			const unitName = units.find(u => u.id === unitId)?.name || `Unidade ${unitId}`;
			const msg = `A fatura de "${unitName}" indica geração de energia própria. Se esta é a unidade geradora, carregue sua fatura na seção acima.`;
			setPdfWarnings(prev => [...prev.filter(w => !w.includes(`"${unitName}"`)), msg]);
		} else if (bill.tipoUnidade !== "geradora") {
			setPdfWarnings(prev => prev.filter(w => !w.includes(`"${units.find(u => u.id === unitId)?.name || `Unidade ${unitId}`}"`)));
		}
	}

	function handleReset() {
		setUnits(initialUnits);
		setResult(null);
		setError(null);
		setGeracaoApp("");
		setInjecaoRede("");
		setPrecoKwh("");
		setGeradoraPdfStatus("idle");
		setPdfWarnings([]);
		setCalcWarnings([]);
		setGeradoraFieldsExpanded(false);
		setResetKey(k => k + 1);
	}

	return (
		<main className="min-h-screen bg-gray-50 py-10 px-4">
			<div className="max-w-3xl mx-auto space-y-6">
				{/* Header */}
				<header className="text-center space-y-1 pb-2">
					<div className="flex items-center justify-center gap-3">
						<img src="/logo.svg" alt="Rateio Solar" className="w-10 h-10 rounded-xl" />
						<h1 className="text-3xl font-bold text-gray-900 tracking-tight">
							Rateio Solar
						</h1>
					</div>
					<p className="text-gray-500 text-sm">
						Rateio justo de energia entre unidades consumidoras com geração
						distribuída
					</p>
				</header>
				{/* Input section */}
				<section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
					<div className="flex items-center justify-between">
						<h2 className="font-semibold text-gray-800">
							Rateio por Cota de Geração
						</h2>
						{hasData && (
							<button
								onClick={handleReset}
								className="text-xs text-gray-400 hover:text-gray-700 border border-gray-200 hover:border-gray-300 rounded-lg px-2.5 py-1 transition-colors"
							>
								Limpar tudo
							</button>
						)}
					</div>

					<UnitForm
						key={resetKey}
						units={units}
						onChange={setUnits}
						onPdfParsed={handlePdfParsed}
						overridePdfStatuses={{ geradora: geradoraPdfStatus }}
						pdfInputIdOverrides={{ geradora: "pdf-geradora" }}
					/>

					{/* Unidade Geradora */}
					<div className="border border-green-100 rounded-xl overflow-hidden">
						{/* Header: label + PDF button + collapse toggle */}
						<div className="flex items-center gap-2 px-3 py-2.5 bg-green-50">
							<p className="flex-1 text-xs font-semibold text-green-700 uppercase tracking-wide">⚡ Unidade Geradora</p>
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
							{geradoraPdfStatus === "idle" && (
								<label htmlFor="pdf-geradora" className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-green-700 hover:text-green-900 border border-green-300 hover:border-green-500 bg-white rounded-lg px-3 transition-colors whitespace-nowrap select-none">
									📄 Carregar PDF da geradora
								</label>
							)}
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

							{/* Collapse toggle — only when fields are available */}
							{(geradoraPdfStatus !== "idle" || geracaoApp !== "" || injecaoRede !== "" || precoKwh !== "") && (
								<button
									type="button"
									onClick={() => setGeradoraFieldsExpanded(v => !v)}
									className="shrink-0 h-10 w-8 flex items-center justify-center text-green-400 hover:text-green-700 transition-colors"
									aria-label={geradoraFieldsExpanded ? "Ocultar campos" : "Ver campos"}
								>
									<span className="text-sm leading-none">{geradoraFieldsExpanded ? "▴" : "▾"}</span>
								</button>
							)}
						</div>

						{/* Fields — hidden until PDF loaded or manual expand */}
						{geradoraFieldsExpanded && (
							<div className="px-3 pb-3 pt-2 border-t border-green-100">
								<div className="grid sm:grid-cols-3 gap-3">
									<div>
										<label className="block text-xs font-medium text-green-700 mb-1">
											Geração total do inversor (kWh) <span className="text-red-400">*</span>
										</label>
										<input
											type="number"
											value={geracaoApp}
											onChange={(e) => setGeracaoApp(e.target.value)}
											placeholder="999"
											min="0"
											step="0.01"
											className="w-full border border-green-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400 focus:border-transparent"
										/>
										<p className="text-xs text-green-600 mt-1">App do inversor — total gerado no período</p>
									</div>
									<div>
										<label className="block text-xs font-medium text-green-700 mb-1">
											Energia injetada na rede (kWh) <span className="text-red-400">*</span>
										</label>
										<input
											type="number"
											value={injecaoRede}
											onChange={(e) => setInjecaoRede(e.target.value)}
											placeholder="999"
											min="0"
											step="0.01"
											className="w-full border border-green-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400 focus:border-transparent"
										/>
										<p className="text-xs text-green-600 mt-1">Fatura da geradora — injetado à distribuidora</p>
									</div>
									<div>
										<label className="block text-xs font-medium text-green-700 mb-1">
											Tarifa média (R$/kWh) <span className="text-red-400">*</span>
										</label>
										<input
											type="number"
											value={precoKwh}
											onChange={(e) => setPrecoKwh(e.target.value)}
											placeholder="0,832352	"
											min="0"
											step="0.001"
											className="w-full border border-green-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400 focus:border-transparent"
										/>
										<p className="text-xs text-green-600 mt-1">TE + TUSD combinados por kWh</p>
									</div>
								</div>
							</div>
						)}

						{/* Manual prompt — when still idle and no data entered */}
						{geradoraPdfStatus === "idle" && geracaoApp === "" && injecaoRede === "" && precoKwh === "" && (
							<div className="px-3 py-2 border-t border-green-100 flex items-center justify-between">
								<span className="text-xs text-gray-300">Campos preenchidos automaticamente após o PDF</span>
								<button
									type="button"
									onClick={() => setGeradoraFieldsExpanded(true)}
									className="text-xs text-blue-400 hover:text-blue-600 underline underline-offset-2 transition-colors shrink-0 ml-3"
								>
									Preencher manualmente
								</button>
							</div>
						)}
					</div>

					{error && (
						<p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
							{error}
						</p>
					)}

					{[...pdfWarnings, ...calcWarnings].length > 0 && (
						<div className="space-y-1.5">
							{[...pdfWarnings, ...calcWarnings].map((w, i) => (
								<p key={i} className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
									⚠ {w}
								</p>
							))}
						</div>
					)}

					<button
						onClick={handleCalculate}
						disabled={geradoraPdfStatus === "idle"}
						className={`w-full font-semibold py-2.5 px-4 rounded-xl transition-colors ${geradoraPdfStatus === "idle"
							? "bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200"
							: "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white"
							}`}
					>
						{geradoraPdfStatus === "idle" ? "Envie a fatura da geradora para calcular" : "Calcular Rateio"}
					</button>
				</section>

				{/* Results section */}
				{result && (
					<section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
						<h2 className="font-semibold text-gray-800">Resultado do Rateio</h2>
						<ResultTable result={result} />

						{/* Details toggle */}
						<div className="border-t border-gray-50 pt-3">
							<button
								onClick={() => setShowDetails((v) => !v)}
								className="text-xs text-gray-400 hover:text-gray-600 flex items-center gap-1.5 transition-colors"
							>
								<span className="text-base leading-none">{showDetails ? "▾" : "▸"}</span>
								{showDetails ? "Ocultar detalhes do cálculo" : "Ver detalhes do cálculo"}
							</button>

							{showDetails && (
								<div className="mt-3 space-y-2">
									<div className="bg-gray-50 rounded-xl p-4 space-y-2 text-sm text-gray-500">
										<div className="flex justify-between">
											<span>Autoconsumo</span>
											<span className="font-medium text-gray-700">{new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(result.autoconsumo)} kWh</span>
										</div>
										<div className="flex justify-between">
											<span>Custo bruto total</span>
											<span className="font-medium text-gray-700">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(result.consumoBrutoTotal)}</span>
										</div>
										<div className="flex justify-between">
											<span>Economia total</span>
											<span className="font-medium text-green-700">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(result.economiaTotal)}</span>
										</div>
										<div className="flex justify-between">
											<span>Benefício por unidade</span>
											<span className="font-medium text-gray-700">{new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(result.beneficioPorUnidade)}</span>
										</div>
									</div>
									<div className="bg-gray-50 rounded-xl p-4 font-mono text-xs text-gray-400 space-y-1">
										<p>autoconsumo = geracaoApp − injecaoRede</p>
										<p>custoBruto[u] = consumo[u] × precoKwh</p>
										<p>economiaTotal = consumoBrutoTotal − pagamentoRealTotal</p>
										<p>beneficio = economiaTotal ÷ {result.extratoUnidades.length} unidades</p>
										<p>custoJusto[u] = custoBruto[u] − beneficio</p>
										<p>transferencia[u] = faturaLiquida[u] − custoJusto[u]</p>
									</div>
								</div>
							)}
						</div>
					</section>
				)}

				{/* Formula explainer — always visible */}
				<FormulaExplainer />
			</div>
		</main>
	);
}
