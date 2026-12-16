"use client";

import { useActionState } from "react";
import { enviarLink, type EstadoEntrar } from "./actions";

export default function FormEntrar({ voltar, erro }: { voltar: string; erro?: string }) {
	const [estado, acao, enviando] = useActionState<EstadoEntrar, FormData>(enviarLink, null);

	return (
		<form action={acao} className="space-y-4">
			<input type="hidden" name="voltar" value={voltar} />
			<label className="block">
				<span className="mb-1 block text-sm font-medium text-gray-700">E-mail</span>
				<input
					type="email"
					name="email"
					required
					autoComplete="email"
					placeholder="voce@exemplo.com"
					className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
				/>
			</label>
			<button
				type="submit"
				disabled={enviando}
				className="w-full rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
			>
				{enviando ? "Enviando…" : "Receber link de acesso"}
			</button>
			{erro && !estado && (
				<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
					{erro}
				</p>
			)}
			{estado && (
				<p
					role={estado.ok ? "status" : "alert"}
					className={`rounded-lg p-3 text-sm ${estado.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
				>
					{estado.mensagem}
				</p>
			)}
		</form>
	);
}
