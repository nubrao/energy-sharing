"use client";

import { useActionState, type ReactNode } from "react";
import type { Estado } from "@/app/grupos/actions";

type Props = {
	acao: (anterior: Estado, form: FormData) => Promise<Estado>;
	children: ReactNode;
	botao: string;
	enviando?: string;
	variante?: "primario" | "secundario" | "perigo";
	className?: string;
};

const BOTOES = {
	primario: "bg-emerald-600 text-white hover:bg-emerald-700",
	secundario: "bg-white text-gray-800 ring-1 ring-gray-300 hover:bg-gray-50",
	perigo: "bg-white text-red-700 ring-1 ring-red-300 hover:bg-red-50",
};

/** Formulário ligado a uma Server Action, com estado de envio e mensagem de resultado. */
export default function FormAcao({ acao, children, botao, enviando = "Salvando…", variante = "primario", className = "" }: Props) {
	const [estado, executar, pendente] = useActionState<Estado, FormData>(acao, null);
	return (
		<form action={executar} className={className}>
			{children}
			<div className="mt-3 flex flex-wrap items-center gap-3">
				<button
					type="submit"
					disabled={pendente}
					className={`rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-60 ${BOTOES[variante]}`}
				>
					{pendente ? enviando : botao}
				</button>
				{estado && (
					<p role={estado.ok ? "status" : "alert"} className={`text-sm ${estado.ok ? "text-emerald-700" : "text-red-700"}`}>
						{estado.mensagem}
					</p>
				)}
			</div>
			{estado?.avisos && estado.avisos.length > 0 && (
				<ul className="mt-2 list-disc space-y-1 rounded-lg bg-amber-50 p-3 pl-6 text-sm text-amber-900">
					{estado.avisos.map((a) => (
						<li key={a}>{a}</li>
					))}
				</ul>
			)}
		</form>
	);
}
