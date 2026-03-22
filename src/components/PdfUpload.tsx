"use client";

import { useRef, useState } from "react";
import { type ParsedBill } from "@/domain/parseEnergyBill";

type ExtractedFields = {
	consumoKwh: string;
	valorEnergia: string;
	energiaGerada: string;
	energiaInjetada: string;
};

type Props = {
	/** Called when the user confirms the extracted (possibly edited) values */
	onApply: (fields: ExtractedFields) => void;
};

function fmt(n: number | undefined): string {
	if (n === undefined) return "";
	return String(n).replace(".", ",");
}

const FIELD_LABELS: Record<keyof ExtractedFields, string> = {
	consumoKwh: "Consumo (kWh)",
	valorEnergia: "Valor de energia — TE+TUSD (R$)",
	energiaGerada: "Energia gerada (kWh)",
	energiaInjetada: "Energia injetada (kWh)",
};

export default function PdfUpload({ onApply }: Props) {
	const inputRef = useRef<HTMLInputElement>(null);
	const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
	const [errorMsg, setErrorMsg] = useState("");
	const [confidence, setConfidence] = useState(0);
	const [fields, setFields] = useState<ExtractedFields>({
		consumoKwh: "",
		valorEnergia: "",
		energiaGerada: "",
		energiaInjetada: "",
	});

	async function handleFile(file: File) {
		if (file.type !== "application/pdf") {
			setErrorMsg("Selecione um arquivo PDF.");
			setStatus("error");
			return;
		}

		setStatus("loading");
		setErrorMsg("");

		const body = new FormData();
		body.append("file", file);

		try {
			const res = await fetch("/api/parse-bill", { method: "POST", body });
			const data = await res.json();

			if (!res.ok) {
				setErrorMsg(data.error ?? "Erro ao processar o PDF.");
				setStatus("error");
				return;
			}

			const bill = data as ParsedBill;
			setConfidence(bill.confidence);
			setFields({
				consumoKwh: fmt(bill.consumoKwh),
				valorEnergia: fmt(bill.valorEnergia),
				energiaGerada: fmt(bill.energiaGerada),
				energiaInjetada: fmt(bill.energiaInjetada),
			});
			setStatus("done");
		} catch {
			setErrorMsg("Falha na comunicação com o servidor.");
			setStatus("error");
		}
	}

	function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		if (file) handleFile(file);
		// reset input so the same file can be re-uploaded
		e.target.value = "";
	}

	function handleDrop(e: React.DragEvent<HTMLDivElement>) {
		e.preventDefault();
		const file = e.dataTransfer.files[0];
		if (file) handleFile(file);
	}

	function handleApply() {
		onApply(fields);
		setStatus("idle");
		setFields({ consumoKwh: "", valorEnergia: "", energiaGerada: "", energiaInjetada: "" });
	}

	const confidencePct = Math.round(confidence * 100);
	const confidenceColor =
		confidencePct >= 75 ? "text-green-600" : confidencePct >= 50 ? "text-yellow-600" : "text-red-500";

	if (status === "idle" || status === "error") {
		return (
			<div className="space-y-2">
				<div
					role="button"
					tabIndex={0}
					onClick={() => inputRef.current?.click()}
					onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
					onDrop={handleDrop}
					onDragOver={(e) => e.preventDefault()}
					className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-200 hover:border-blue-400 rounded-xl py-5 px-4 cursor-pointer transition-colors text-center"
				>
					<span className="text-2xl">📄</span>
					<span className="text-sm text-gray-500">
						Arraste uma fatura em PDF ou{" "}
						<span className="text-blue-600 font-medium underline underline-offset-2">
							clique para selecionar
						</span>
					</span>
					<span className="text-xs text-gray-400">Preenche os campos automaticamente</span>
				</div>

				<input
					ref={inputRef}
					type="file"
					accept="application/pdf"
					className="hidden"
					onChange={handleInputChange}
				/>

				{status === "error" && (
					<p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
						{errorMsg}
					</p>
				)}
			</div>
		);
	}

	if (status === "loading") {
		return (
			<div className="flex items-center gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
				<span className="animate-spin text-lg">⏳</span>
				<span className="text-sm text-blue-700">Lendo fatura…</span>
			</div>
		);
	}

	// status === "done"
	return (
		<div className="space-y-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
			{/* Header */}
			<div className="flex items-start justify-between gap-2">
				<div>
					<p className="text-sm font-medium text-amber-900">
						📋 Dados extraídos da fatura
					</p>
					<p className="text-xs text-amber-700 mt-0.5">
						Confira os valores antes de calcular
					</p>
				</div>
				<span className={`text-xs font-semibold ${confidenceColor} shrink-0`}>
					Confiança: {confidencePct}%
				</span>
			</div>

			{/* Editable fields */}
			<div className="grid sm:grid-cols-2 gap-2">
				{(Object.keys(fields) as (keyof ExtractedFields)[]).map((key) => (
					<div key={key}>
						<label className="block text-xs font-medium text-amber-800 mb-0.5">
							{FIELD_LABELS[key]}
						</label>
						<input
							type="text"
							inputMode="decimal"
							value={fields[key]}
							onChange={(e) => setFields((prev) => ({ ...prev, [key]: e.target.value }))}
							placeholder="—"
							className={`w-full border rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent ${fields[key] ? "border-gray-200" : "border-amber-200 placeholder-amber-300"
								}`}
						/>
					</div>
				))}
			</div>

			{/* Actions */}
			<div className="flex items-center justify-between gap-2 pt-1">
				<button
					type="button"
					onClick={() => { setStatus("idle"); }}
					className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
				>
					Cancelar
				</button>
				<button
					type="button"
					onClick={handleApply}
					className="bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors"
				>
					Usar estes valores
				</button>
			</div>
		</div>
	);
}
