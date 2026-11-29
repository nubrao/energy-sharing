"use client";

import { useState } from "react";
import type { ParsedBill } from "@/domain/parseEnergyBill";

export type UnitInput = {
	id: string;
	name: string;
	/** kWh compensados com créditos solares na fatura */
	creditos: string;
	/** Saldo da unidade no banco de kWh antes deste ciclo */
	saldoAnterior: string;
	cosip: string;
	multasJuros: string;
	valorFatura: string;
};

type PdfStatus = "idle" | "loading" | "done" | "warning" | "error";

type Props = {
	units: UnitInput[];
	onChange: (units: UnitInput[]) => void;
	onPdfParsed?: (unitId: string, bill: ParsedBill) => void;
	overridePdfStatuses?: Record<string, PdfStatus>;
	/** For these unit ids, PDF buttons forward clicks to an external <input> by id instead of rendering their own */
	pdfInputIdOverrides?: Record<string, string>;
};

/** Returns true when user has entered any field data for a unit */
function hasManualData(unit: UnitInput) {
	return unit.creditos !== "" || unit.saldoAnterior !== "" || unit.cosip !== "" || unit.valorFatura !== "";
}

export default function UnitForm({ units, onChange, onPdfParsed, overridePdfStatuses, pdfInputIdOverrides }: Props) {
	const [focusedValorId, setFocusedValorId] = useState<string | null>(null);
	const [pdfStatuses, setPdfStatuses] = useState<Record<string, PdfStatus>>({});
	const [detectedTypes, setDetectedTypes] = useState<Record<string, "geradora" | "receptora">>({});
	// Track which units have their fields expanded (open)
	const [expanded, setExpanded] = useState<Record<string, boolean>>({});
	// Track which units chose manual entry without PDF
	const [manualMode, setManualMode] = useState<Record<string, boolean>>({});

	function addUnit() {
		const id = String(Date.now());
		const receptoraCount = units.filter(u => u.id !== "geradora").length;
		onChange([
			...units,
			{ id, name: `Unidade ${receptoraCount + 1}`, creditos: "", saldoAnterior: "", cosip: "", multasJuros: "", valorFatura: "" },
		]);
	}

	function removeUnit(id: string) {
		onChange(units.filter((u) => u.id !== id));
		setPdfStatuses((prev) => { const next = { ...prev }; delete next[id]; return next; });
		setExpanded((prev) => { const next = { ...prev }; delete next[id]; return next; });
		setManualMode((prev) => { const next = { ...prev }; delete next[id]; return next; });
	}

	function updateUnit(id: string, field: keyof UnitInput, value: string) {
		onChange(units.map((u) => (u.id === id ? { ...u, [field]: value } : u)));
	}

	function toggleExpanded(id: string) {
		setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
	}

	async function handlePdfFile(unitId: string, file: File) {
		if (file.type !== "application/pdf") {
			setPdfStatuses((prev) => ({ ...prev, [unitId]: "error" }));
			return;
		}
		setPdfStatuses((prev) => ({ ...prev, [unitId]: "loading" }));
		const body = new FormData();
		body.append("file", file);
		try {
			const res = await fetch("/api/parse-bill", { method: "POST", body });
			const data = (await res.json()) as ParsedBill & { error?: string };
			if (!res.ok) {
				setPdfStatuses((prev) => ({ ...prev, [unitId]: "error" }));
				return;
			}
			onChange(
				units.map((u) =>
					u.id === unitId
						? {
							...u,
							name: data.unidadeConsumidora ?? u.name,
							creditos: data.creditosCompensadosKwh !== undefined ? String(data.creditosCompensadosKwh) : u.creditos,
							cosip: data.cosip !== undefined ? String(data.cosip) : u.cosip,
							multasJuros: data.multasJuros !== undefined ? String(data.multasJuros) : u.multasJuros,
							valorFatura: data.valorEnergia !== undefined ? String(data.valorEnergia) : u.valorFatura,
						}
						: u
				)
			);
			setDetectedTypes((prev) => ({ ...prev, [unitId]: data.tipoUnidade }));
			setPdfStatuses((prev) => ({
				...prev,
				[unitId]: data.confidence < 0.5 ? "warning" : "done",
			}));
			// Auto-expand fields after PDF is loaded so user can review
			setExpanded((prev) => ({ ...prev, [unitId]: true }));
			onPdfParsed?.(unitId, data);
		} catch {
			setPdfStatuses((prev) => ({ ...prev, [unitId]: "error" }));
		}
	}

	return (
		<div className="space-y-3">
			{units.map((unit) => {
				const isGeradora = unit.id === "geradora";
				const pdfStatus = overridePdfStatuses?.[unit.id] ?? pdfStatuses[unit.id] ?? "idle";
				const externalPdfId = pdfInputIdOverrides?.[unit.id];
				const inputId = externalPdfId ?? `pdf-${unit.id}`;
				const nameIsGeradora = isGeradora || detectedTypes[unit.id] === "geradora";

				// Fields are shown when: PDF loaded, manual mode, or unit already has data
				const pdfLoaded = pdfStatus === "done" || pdfStatus === "warning" || pdfStatus === "error";
				const showFields = pdfLoaded || manualMode[unit.id] || hasManualData(unit);
				const isExpanded = expanded[unit.id] ?? false;

				const nameInputClass = `w-full h-10 border rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:border-transparent ${nameIsGeradora ? "border-green-400 focus:ring-green-500" : "border-gray-200 focus:ring-blue-500"
					}`;

				return (
					<div key={unit.id} className="border border-gray-100 rounded-xl overflow-hidden">
						{/* Card header: [name + PDF + remove] | [collapse] */}
						<div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-gray-50">
							{/* Left group: name + PDF button + remove */}
							<div className="flex items-center gap-2 min-w-0">
								{/* Name input */}
								<div className="w-[112px] sm:w-[240px] shrink-0">
									<input
										type="text"
										value={unit.name}
										onChange={(e) => updateUnit(unit.id, "name", e.target.value)}
										placeholder="Nome da unidade"
										className={nameInputClass}
									/>
								</div>

								{/* PDF button */}
								{!externalPdfId && (
									<input
										type="file"
										accept="application/pdf"
										id={`pdf-${unit.id}`}
										className="hidden"
										onChange={(e) => {
											const f = e.target.files?.[0];
											if (f) handlePdfFile(unit.id, f);
											e.target.value = "";
										}}
									/>
								)}
								{pdfStatus === "idle" && (
									<label
										htmlFor={inputId}
										className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-blue-500 hover:text-blue-700 border border-blue-200 hover:border-blue-400 bg-white rounded-lg px-3 transition-colors select-none whitespace-nowrap"
									>
										Carregar PDF
									</label>
								)}
								{pdfStatus === "loading" && (
									<span className="shrink-0 h-10 flex items-center text-xs text-gray-400 animate-pulse border border-gray-200 rounded-lg px-3 whitespace-nowrap">
										Processando...
									</span>
								)}
								{pdfStatus === "done" && (
									<label
										htmlFor={inputId}
										className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-green-600 font-medium border border-green-200 bg-green-50 hover:bg-green-100 rounded-lg px-3 transition-colors select-none whitespace-nowrap"
										title="Clique para trocar o PDF"
									>
										PDF carregado
									</label>
								)}
								{pdfStatus === "warning" && (
									<label
										htmlFor={inputId}
										className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-amber-600 font-medium border border-amber-200 bg-amber-50 hover:bg-amber-100 rounded-lg px-3 transition-colors select-none whitespace-nowrap"
										title="Clique para trocar o PDF"
									>
										Verificar
									</label>
								)}
								{pdfStatus === "error" && (
									<label
										htmlFor={inputId}
										className="shrink-0 h-10 flex items-center cursor-pointer text-xs text-red-500 border border-red-200 bg-red-50 hover:bg-red-100 rounded-lg px-3 transition-colors select-none whitespace-nowrap"
										title="Clique para tentar novamente"
									>
										Erro — tentar novamente
									</label>
								)}

								{/* Remove button — inside left group, next to PDF button */}
								{!isGeradora && (
									<button
										onClick={() => removeUnit(unit.id)}
										disabled={units.length <= 2}
										title="Remover unidade"
										aria-label={`Remover ${unit.name}`}
										className="shrink-0 text-gray-300 hover:text-red-400 disabled:opacity-20 disabled:cursor-not-allowed text-xl leading-none transition-colors"
									>
										×
									</button>
								)}
							</div>

							{/* Collapse toggle — always flush right, never hidden */}
							{showFields && (
								<button
									type="button"
									onClick={() => toggleExpanded(unit.id)}
									className="shrink-0 h-10 w-8 flex items-center justify-center text-gray-400 hover:text-gray-600 transition-colors"
									aria-label={isExpanded ? "Ocultar campos" : "Ver campos"}
									title={isExpanded ? "Ocultar campos" : "Ver campos"}
								>
									<span className="text-sm leading-none">{isExpanded ? "▴" : "▾"}</span>
								</button>
							)}

						</div>

						{/* Fields panel */}
						{showFields && isExpanded && (
							<div className="px-3 pb-3 pt-2 border-t border-gray-100 space-y-2">
								<div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
									<div>
										<label className="block text-xs text-gray-400 mb-1" title="Energia compensada com créditos solares na fatura (linha “EI … TE G2”)">Créditos usados (kWh)</label>
										<input
											type="number"
											value={unit.creditos}
											onChange={(e) => updateUnit(unit.id, "creditos", e.target.value)}
											placeholder="0"
											min="0"
											step="0.001"
											className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
										/>
									</div>
									<div>
										<label className="block text-xs text-gray-400 mb-1" title="Saldo de kWh desta casa no fim do ciclo anterior (pode ser negativo)">Saldo anterior (kWh)</label>
										<input
											type="number"
											value={unit.saldoAnterior}
											onChange={(e) => updateUnit(unit.id, "saldoAnterior", e.target.value)}
											placeholder="0"
											step="0.01"
											className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
										/>
									</div>
									<div>
										<label className="block text-xs text-gray-400 mb-1">COSIP (R$)</label>
										<input
											type="number"
											value={unit.cosip}
											onChange={(e) => updateUnit(unit.id, "cosip", e.target.value)}
											placeholder="0,00"
											min="0"
											step="0.01"
											className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
										/>
									</div>
									<div>
										<label className="block text-xs text-gray-400 mb-1">Multas / Juros (R$)</label>
										<input
											type="number"
											value={unit.multasJuros}
											onChange={(e) => updateUnit(unit.id, "multasJuros", e.target.value)}
											placeholder="0,00"
											min="0"
											step="0.01"
											className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
										/>
									</div>
									<div>
										<div className="flex items-center justify-between mb-1">
											<label className="text-xs text-gray-400">Valor fatura (R$)</label>
										</div>
										<div className="relative">
											{focusedValorId === unit.id && (
												<div
													role="tooltip"
													className="absolute bottom-full left-0 right-0 mb-1.5 bg-gray-800 text-white text-xs rounded-lg px-3 py-2 leading-relaxed shadow-lg z-10 pointer-events-none"
												>
													Valor total da fatura conforme impresso na conta (inclui COSIP, juros e multa).
													<span className="absolute top-full left-4 border-4 border-transparent border-t-gray-800" />
												</div>
											)}
											<input
												type="number"
												value={unit.valorFatura}
												onChange={(e) => updateUnit(unit.id, "valorFatura", e.target.value)}
												onFocus={() => setFocusedValorId(unit.id)}
												onBlur={() => setFocusedValorId(null)}
												placeholder="0,00"
												min="0"
												step="0.01"
												className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white	 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
											/>
										</div>
									</div>
								</div>
							</div>
						)}

						{/* Manual entry prompt — shown when PDF not yet loaded and no data */}
						{!showFields && (
							<div className="px-3 py-2 border-t border-gray-100 flex items-center justify-between">
								<button
									type="button"
									onClick={() => {
										setManualMode((prev) => ({ ...prev, [unit.id]: true }));
										setExpanded((prev) => ({ ...prev, [unit.id]: true }));
									}}
									className="text-xs text-blue-400 hover:text-blue-600 underline underline-offset-2 transition-colors shrink-0 ml-3"
								>
									Preencher manualmente
								</button>
							</div>
						)}
					</div>
				);
			})}

			<button
				onClick={addUnit}
				className="text-sm text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 transition-colors pt-1"
			>
				<span className="text-base leading-none">+</span> Adicionar unidade
			</button>
		</div>
	);
}


