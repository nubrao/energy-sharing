import type { InputHTMLAttributes } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & { rotulo: string; dica?: string };

/** Campo com rótulo. Números usam texto com teclado decimal, para aceitar "1.234,56". */
export default function Campo({ rotulo, dica, className = "", ...input }: Props) {
	return (
		<label className={`block ${className}`}>
			<span className="mb-1 block text-xs font-medium text-gray-700">{rotulo}</span>
			<input
				{...input}
				className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-gray-100"
			/>
			{dica && <span className="mt-1 block text-xs text-gray-500">{dica}</span>}
		</label>
	);
}
