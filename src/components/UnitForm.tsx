"use client";

import { useState } from "react";
import type { ParsedBill } from "@/domain/parseEnergyBill";

export type UnitInput = {
	id: string;
	name: string;
	consumoBruto: string;
	cosip: string;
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

export default function UnitForm({ units, onChange, onPdfParsed, overridePdfStatuses, pdfInputIdOverrides }: Props) {
	const [showHelp, setShowHelp] = useState(false);
	const [focusedValorId, setFocusedValorId] = useState<string | null>(null);
	const [pdfStatuses, setPdfStatuses] = useState<Record<string, PdfStatus>>({});
	const [detectedTypes, setDetectedTypes] = useState<Record<string, "geradora" | "receptora">>({});

	function addUnit() {
		const id = String(Date.now());
		const receptoraCount = units.filter(u => u.id !== "geradora").length;
		onChange([
			...units,
			{ id, name: `Unidade ${receptoraCount + 1}`, consumoBruto: "", cosip: "", valorFatura: "" },
		]);
	}

	function removeUnit(id: string) {
		onChange(units.filter((u) => u.id !== id));
		setPdfStatuses((prev) => {
			const next = { ...prev };
			delete next[id];
			return next;
		});
	}

	function updateUnit(id: string, field: keyof UnitInput, value: string) {
		onChange(units.map((u) => (u.id === id ? { ...u, [field]: value } : u)));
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
							consumoBruto: data.consumoKwh !== undefined ? String(data.consumoKwh) : u.consumoBruto,
							cosip: data.cosip !== undefined ? String(data.cosip) : u.cosip,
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
			onPdfParsed?.(unitId, data);
		} catch {
			setPdfStatuses((prev) => ({ ...prev, [unitId]: "error" }));
		}
	}

	return (
		<div className="space-y-3">
			{/* Header — desktop */}
			<div className="hidden sm:grid gap-2 text-xs font-medium text-gray-400 uppercase tracking-wide px-1 sm:grid-cols-[1fr_110px_110px_110px_110px_32px]">
				<span>Nome</span>
				<span className="text-right">Consumo bruto (kWh)</span>
				<span className="text-right">COSIP (R$)</span>
				<span className="text-right">Valor fatura (R$)</span>
				<span className="text-center">PDF</span>
				<span />
			</div>

			{/* Help panel — inline, no overlay */}
			{showHelp && (
				<div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-sm space-y-3">
					<div className="flex items-start justify-between gap-2">
						<p className="font-medium text-blue-800 text-xs uppercase tracking-wide">
							Como encontrar o valor de energia na fatura
						</p>
						<button
							type="button"
							onClick={() => setShowHelp(false)}
							className="shrink-0 text-blue-300 hover:text-blue-600 text-base leading-none"
							aria-label="Fechar ajuda"
						>
							×
						</button>
					</div>

					<div className="grid sm:grid-cols-2 gap-3">
						<div className="space-y-1.5">
							<p className="text-xs font-semibold text-blue-700">✓ Procure e some:</p>
							<ul className="space-y-1 text-xs text-blue-700">
								<li className="flex gap-1.5"><span className="text-blue-400">›</span>Consumo TE (Tarifa de Energia)</li>
								<li className="flex gap-1.5"><span className="text-blue-400">›</span>Consumo TUSD (Uso do Sistema)</li>
								<li className="flex gap-1.5"><span className="text-blue-400">›</span>Ou use diretamente o subtotal de energia</li>
							</ul>
						</div>
						<div className="space-y-1.5">
							<p className="text-xs font-semibold text-red-500">✗ Não incluir:</p>
							<ul className="space-y-1 text-xs text-red-500">
								<li className="flex gap-1.5"><span className="text-red-300">›</span>COSIP (iluminação pública)</li>
								<li className="flex gap-1.5"><span className="text-red-300">›</span>Juros ou multa por atraso</li>
								<li className="flex gap-1.5"><span className="text-red-300">›</span>Outros encargos ou tributos</li>
							</ul>
						</div>
					</div>

					<p className="text-xs text-blue-500 border-t border-blue-100 pt-2">
						Compensações de energia solar já estão refletidas no subtotal — use esse valor diretamente.
					</p>
				</div>
			)}

			{/* Rows */}
			{units.map((unit) => {
				const isGeradora = unit.id === "geradora";
				const pdfStatus = overridePdfStatuses?.[unit.id] ?? pdfStatuses[unit.id] ?? "idle";
				const externalPdfId = pdfInputIdOverrides?.[unit.id];
				const inputId = externalPdfId ?? `pdf-${unit.id}`;
				const nameIsGeradora = isGeradora || detectedTypes[unit.id] === "geradora";
				const nameInputClass = `w-full h-10 border rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:border-transparent ${nameIsGeradora
						? "border-green-400 focus:ring-green-500"
						: "border-gray-200 focus:ring-blue-500"
					}`;
				return (
					<div
						key={unit.id}
						className="flex flex-col sm:grid gap-2 items-start sm:items-center sm:grid-cols-[1fr_110px_110px_110px_110px_32px] bg-gray-50 sm:bg-transparent rounded-lg sm:rounded-none p-3 sm:p-0"
					>
						<div className="w-full">
							<label className="block text-xs text-gray-400 sm:hidden mb-1">
								Nome
							</label>
							<input
								type="text"
								value={unit.name}
								onChange={(e) => updateUnit(unit.id, "name", e.target.value)}
								placeholder="Nome da unidade"
								className={nameInputClass}
							/>
						</div>

						<div className="w-full sm:w-auto">
							<label className="block text-xs text-gray-400 sm:hidden mb-1">
								Consumo bruto (kWh)
							</label>
							<input
								type="number"
								value={unit.consumoBruto}
								onChange={(e) => updateUnit(unit.id, "consumoBruto", e.target.value)}
								placeholder="0"
								min="0"
								step="0.1"
								className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white text-right focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
							/>
						</div>

						<div className="w-full sm:w-auto">
							<label className="block text-xs text-gray-400 sm:hidden mb-1">
								COSIP (R$)
							</label>
							<input
								type="number"
								value={unit.cosip}
								onChange={(e) => updateUnit(unit.id, "cosip", e.target.value)}
								placeholder="0,00"
								min="0"
								step="0.01"
								className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white text-right focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
							/>
						</div>

						<div className="w-full sm:w-auto">
							<div className="flex items-center justify-between sm:hidden mb-1">
								<label className="text-xs text-gray-400">Valor fatura (R$)</label>
								<button
									type="button"
									onClick={() => setShowHelp((v) => !v)}
									className="text-xs text-blue-500 hover:text-blue-700 underline underline-offset-2 transition-colors"
								>
									Não sei onde encontrar
								</button>
							</div>
							<div className="relative">
								{focusedValorId === unit.id && (
									<div
										role="tooltip"
										className="absolute bottom-full left-0 right-0 mb-1.5 bg-gray-800 text-white text-xs rounded-lg px-3 py-2 leading-relaxed shadow-lg z-10 pointer-events-none"
									>
										Valor total da fatura (TE+TUSD). Não inclua COSIP, juros ou multa.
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
									className="w-full h-10 border border-gray-200 rounded-lg px-3 text-sm bg-white text-right focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
								/>
							</div>
						</div>

						{/* Per-unit PDF upload */}
						<div className="w-full sm:w-auto">
							<label className="block text-xs text-gray-400 sm:hidden mb-1">
								Fatura PDF
							</label>
							{/* Only render internal file input when not redirecting to an external one */}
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
									className="w-full h-10 flex items-center justify-center cursor-pointer text-xs text-blue-500 hover:text-blue-700 border border-blue-200 hover:border-blue-400 bg-white rounded-lg px-3 transition-colors select-none"
								>
									Carregar PDF
								</label>
							)}
							{pdfStatus === "loading" && (
								<span className="w-full h-10 flex items-center justify-center text-xs text-gray-400 animate-pulse border border-gray-200 rounded-lg px-3">
									Processando...
								</span>
							)}
							{pdfStatus === "done" && (
								<label
									htmlFor={inputId}
									className="w-full h-10 flex items-center justify-center cursor-pointer text-xs text-green-600 font-medium border border-green-200 bg-green-50 hover:bg-green-100 rounded-lg px-3 transition-colors select-none whitespace-nowrap"
									title="Clique para trocar o PDF"
								>
									✓ Fatura carregada
								</label>
							)}
							{pdfStatus === "warning" && (
								<label
									htmlFor={inputId}
									className="w-full h-10 flex items-center justify-center cursor-pointer text-xs text-amber-600 font-medium border border-amber-200 bg-amber-50 hover:bg-amber-100 rounded-lg px-3 transition-colors select-none whitespace-nowrap"
									title="Clique para trocar o PDF"
								>
									⚠ Verificar fatura
								</label>
							)}
							{pdfStatus === "error" && (
								<label
									htmlFor={inputId}
									className="w-full h-10 flex items-center justify-center cursor-pointer text-xs text-red-500 border border-red-200 bg-red-50 hover:bg-red-100 rounded-lg px-3 transition-colors select-none whitespace-nowrap"
									title="Clique para tentar novamente"
								>
									✗ Erro — tentar novamente
								</label>
							)}
						</div>

						{!isGeradora && (
							<button
								onClick={() => removeUnit(unit.id)}
								disabled={units.length <= 2}
								title="Remover unidade"
								aria-label={`Remover ${unit.name}`}
								className="self-center text-gray-300 hover:text-red-400 disabled:opacity-20 disabled:cursor-not-allowed text-xl leading-none transition-colors"
							>
								×
							</button>
						)}
					</div>
				);
			})}

			<div className="flex items-center justify-between pt-1">
				<button
					onClick={addUnit}
					className="text-sm text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 transition-colors"
				>
					<span className="text-base leading-none">+</span> Adicionar unidade
				</button>

				<button
					type="button"
					onClick={() => setShowHelp((v) => !v)}
					className="hidden sm:block text-xs text-gray-400 hover:text-blue-600 underline underline-offset-2 transition-colors"
				>
					Não sei onde encontrar o valor
				</button>
			</div>
		</div>
	);
}
