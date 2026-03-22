"use client";

import { useState } from "react";
import { calcularRateio, type CalculationResult } from "@/domain/rateio";
import UnitForm, { type UnitInput } from "@/components/UnitForm";
import type { ParsedBill } from "@/domain/parseEnergyBill";
import ResultTable from "@/components/ResultTable";
import FormulaExplainer from "@/components/FormulaExplainer";

const initialUnits: UnitInput[] = [
	{ id: "1", name: "Unidade 1", consumoKwh: "", valorCobrado: "" },
	{ id: "2", name: "Unidade 2", consumoKwh: "", valorCobrado: "" },
];

function parseNum(raw: string) {
	return parseFloat(raw.replace(",", "."));
}

export default function Home() {
	const [units, setUnits] = useState<UnitInput[]>(initialUnits);
	const [result, setResult] = useState<CalculationResult | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [showDetails, setShowDetails] = useState(false);
	const [energiaGerada, setEnergiaGerada] = useState("");
	const [custoTotalCota, setCustoTotalCota] = useState("");
	const [geradoraPdfStatus, setGeradoraPdfStatus] = useState<"idle" | "loading" | "done" | "warning" | "error">("idle");
	const [valorEnergiasUpload, setValorEnergiasUpload] = useState<Record<string, number>>({});
	const [overridePdfStatuses, setOverridePdfStatuses] = useState<Record<string, "idle" | "loading" | "done" | "warning" | "error">>({})
	const [pdfWarnings, setPdfWarnings] = useState<string[]>([]);
	const [calcWarnings, setCalcWarnings] = useState<string[]>([]);

	const hasData =
		result !== null ||
		pdfWarnings.length > 0 ||
		calcWarnings.length > 0 ||
		geradoraPdfStatus !== "idle" ||
		energiaGerada !== "" ||
		custoTotalCota !== "" ||
		units.some((u) => u.consumoKwh !== "" || u.valorCobrado !== "");

	function computeCustoTotal(map: Record<string, number>): string {
		const vals = Object.values(map);
		if (vals.length === 0) return "";
		return String(Math.round(vals.reduce((s, v) => s + v, 0) * 100) / 100);
	}

	function handleCalculate() {
		setError(null);
		setCalcWarnings([]);

		try {
			const domainUnits = units.map((u) => ({
				id: u.id,
				name: u.name.trim() || `Unidade ${u.id}`,
				consumoKwh: parseNum(u.consumoKwh),
				valorCobrado: parseNum(u.valorCobrado) || 0,
			}));

			const invalidConsumo = domainUnits.find((u) => isNaN(u.consumoKwh));
			if (invalidConsumo) throw new Error(`Consumo inválido em "${invalidConsumo.name}"`);

			const energiageradaKwh = parseNum(energiaGerada);
			if (isNaN(energiageradaKwh) || energiageradaKwh <= 0)
				throw new Error("Informe a energia gerada total (kWh)");

			const custoTotal = custoTotalCota ? parseNum(custoTotalCota) : undefined;
			if (custoTotal !== undefined && isNaN(custoTotal))
				throw new Error("Custo total inválido");

			const rateioResult = calcularRateio({ units: domainUnits, energiageradaKwh, custoTotalEnergia: custoTotal });
			setResult(rateioResult);
			if (rateioResult.warnings.length > 0) setCalcWarnings(rateioResult.warnings);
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
		// Limpa o aviso anterior antes de processar o novo PDF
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
			// energiaInjetada (CELESC) = energia distribuída às consumidoras
			// energiaGerada (outros formatos) = produção total dos painéis
			const gerada = data.energiaInjetada ?? data.energiaGerada;
			if (gerada !== undefined) setEnergiaGerada(String(gerada));

			// Avisa se a fatura enviada para a geradora não indica produção própria
			if (data.tipoUnidade === "receptora") {
				setPdfWarnings((prev) => [
					...prev,
					"A fatura da Unidade Geradora não indica produção de energia (sem 'Energia Gerada'). Verifique se enviou a fatura correta.",
				]);
			}

			// Fill first unit row with geradora's own consumption + valor (avoids double upload)
			if (units.length > 0) {
				const u0id = units[0].id;
				setUnits(units.map((u, i) =>
					i === 0
						? {
							...u,
							name: "Unidade Geradora",
							consumoKwh: data.consumoKwh !== undefined ? String(data.consumoKwh) : u.consumoKwh,
							valorCobrado: data.valorEnergia !== undefined ? String(data.valorEnergia) : u.valorCobrado,
						}
						: u
				));
				// Track valorEnergia and auto-sum custo total
				const newMap = { ...valorEnergiasUpload };
				if (data.valorEnergia !== undefined) newMap[u0id] = data.valorEnergia;
				setValorEnergiasUpload(newMap);
				setCustoTotalCota(computeCustoTotal(newMap));
				// Mark first unit row status (no need to upload again)
				setOverridePdfStatuses(prev => ({ ...prev, [u0id]: data.confidence < 0.5 ? "warning" : "done" }));
			}

			setGeradoraPdfStatus(data.confidence < 0.5 ? "warning" : "done");
		} catch {
			setGeradoraPdfStatus("error");
		}
	}

	function handlePdfParsed(unitId: string, bill: ParsedBill) {
		if (bill.valorEnergia !== undefined) {
			// Update per-unit valorCobrado (needed for compensacao = custoJusto − valorCobrado)
			setUnits(prev => prev.map(u =>
				u.id === unitId ? { ...u, valorCobrado: String(bill.valorEnergia) } : u
			));
			const newMap = { ...valorEnergiasUpload, [unitId]: bill.valorEnergia };
			setValorEnergiasUpload(newMap);
			setCustoTotalCota(computeCustoTotal(newMap));
		}
		// Avisa se a fatura indica geração própria; remove o aviso se a nova fatura estiver correta
		if (bill.tipoUnidade === "geradora") {
			const unitName = units.find(u => u.id === unitId)?.name || `Unidade ${unitId}`;
			const msg = `A fatura de "${unitName}" indica geração de energia própria. Se esta é a unidade geradora, carregue sua fatura na seção acima.`;
			setPdfWarnings(prev => [...prev.filter(w => !w.includes(`"${unitName}"`)), msg]);
		} else {
			// Fatura correta (receptora) — remove qualquer aviso anterior desta unidade
			setPdfWarnings(prev => prev.filter(w => !w.includes(`"${units.find(u => u.id === unitId)?.name || `Unidade ${unitId}`}"`)));
		}
	}

	function handleReset() {
		setUnits(initialUnits);
		setResult(null);
		setError(null);
		setEnergiaGerada("");
		setCustoTotalCota("");
		setGeradoraPdfStatus("idle");
		setValorEnergiasUpload({});
		setOverridePdfStatuses({});
		setPdfWarnings([]);
		setCalcWarnings([]);
	}

	return (
		<main className="min-h-screen bg-gray-50 py-10 px-4">
			<div className="max-w-3xl mx-auto space-y-6">
				{/* Header */}
				<header className="text-center space-y-1 pb-2">
					<h1 className="text-3xl font-bold text-gray-900 tracking-tight">
						⚡ Energy Sharing
					</h1>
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

					{/* Unidade Geradora */}
					<div className="bg-green-50 border border-green-100 rounded-xl p-4 space-y-3">
						<div className="flex items-center justify-between">
							<p className="text-xs font-semibold text-green-700 uppercase tracking-wide">⚡ Unidade Geradora</p>
							<div>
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
									<label htmlFor="pdf-geradora" className="cursor-pointer text-xs text-green-700 hover:text-green-900 border border-green-300 hover:border-green-500 rounded-lg px-2 py-1.5 transition-colors whitespace-nowrap select-none">
										📄 Carregar PDF da geradora
									</label>
								)}
								{geradoraPdfStatus === "loading" && (
									<span className="text-xs text-green-600 animate-pulse border border-green-200 rounded-lg px-2 py-1.5 whitespace-nowrap">⏳ Processando...</span>
								)}
								{geradoraPdfStatus === "done" && (
									<label htmlFor="pdf-geradora" className="cursor-pointer text-xs text-green-700 font-medium py-1.5 whitespace-nowrap select-none" title="Clique para trocar o PDF">
										✓ Dados extraídos
									</label>
								)}
								{geradoraPdfStatus === "warning" && (
									<label htmlFor="pdf-geradora" className="cursor-pointer text-xs text-amber-600 font-medium py-1.5 whitespace-nowrap select-none" title="Clique para trocar o PDF">
										⚠ Verifique os valores
									</label>
								)}
								{geradoraPdfStatus === "error" && (
									<label htmlFor="pdf-geradora" className="cursor-pointer text-xs text-red-600 border border-red-300 hover:border-red-500 rounded-lg px-2 py-1.5 transition-colors whitespace-nowrap select-none">
										✗ Erro — tentar novamente
									</label>
								)}
							</div>
						</div>

						<div className="grid sm:grid-cols-2 gap-3">
							<div>
								<label className="block text-xs font-medium text-green-700 mb-1">
									Energia gerada total (kWh) <span className="text-red-400">*</span>
								</label>
								<input
									type="number"
									value={energiaGerada}
									onChange={(e) => setEnergiaGerada(e.target.value)}
									placeholder="600"
									min="0"
									step="0.1"
									className="w-full border border-green-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400 focus:border-transparent"
								/>
								<p className="text-xs text-green-600 mt-1">Total gerado no período (inclui consumo direto + injetado)</p>
							</div>
							<div>
								<label className="block text-xs font-medium text-green-700 mb-1">
									Custo total de energia — TE+TUSD (R$)
								</label>
								<input
									type="number"
									value={custoTotalCota}
									onChange={(e) => setCustoTotalCota(e.target.value)}
									placeholder="Soma das faturas"
									min="0"
									step="0.01"
									className="w-full border border-green-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-400 focus:border-transparent"
								/>
								<p className="text-xs text-green-600 mt-1">
									{Object.keys(valorEnergiasUpload).length > 0
										? "Calculado automaticamente pelas faturas anexadas"
										: "Opcional — se não informado, soma os valores das faturas"}
								</p>
							</div>
						</div>
					</div>

					{/* Unidades Consumidoras separator */}
					<div className="flex items-center gap-2">
						<p className="text-xs font-medium text-gray-400 uppercase tracking-wide shrink-0">Unidades Consumidoras</p>
						<div className="flex-1 border-t border-gray-100" />
					</div>

					<UnitForm
						units={units}
						onChange={setUnits}
						onPdfParsed={handlePdfParsed}
						showValorCobrado={true}
						overridePdfStatuses={overridePdfStatuses}
					/>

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
						className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-2.5 px-4 rounded-xl transition-colors"
					>
						Calcular Rateio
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
											<span>Consumo total</span>
											<span className="font-medium text-gray-700">{result.totalConsumo} kWh</span>
										</div>
										<div className="flex justify-between">
											<span>Custo total de energia</span>
											<span className="font-medium text-gray-700">R$ {result.totalCusto.toFixed(2)}</span>
										</div>
										<div className="flex justify-between">
											<span>Custo médio por kWh</span>
											<span className="font-medium text-gray-700">R$ {result.custoKwh.toFixed(4)}</span>
										</div>
									</div>
									<div className="bg-gray-50 rounded-xl p-4 font-mono text-xs text-gray-400 space-y-1">
										<p>energiaRede = {result.totalConsumo} − {result.energiageradaKwh} = {(result.totalConsumo - result.energiageradaKwh).toFixed(2)} kWh</p>
										<p>custoKwh = {result.totalCusto.toFixed(2)} ÷ {(result.totalConsumo - result.energiageradaKwh).toFixed(2)} = R$ {result.custoKwh.toFixed(4)}/kWh</p>
										<p>cota = {result.energiageradaKwh} ÷ {result.results.length} = {(result.energiageradaKwh / result.results.length).toFixed(2)} kWh</p>
										<p>excedente = consumo − cota</p>
										<p>compensação = excedente × custoKwh</p>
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
