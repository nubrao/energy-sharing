import Link from "next/link";
import type { Metadata } from "next";
import FormEntrar from "./FormEntrar";
import { caminhoSeguro } from "@/lib/caminho";

export const metadata: Metadata = { title: "Entrar — Rateio Solar" };

const ERROS: Record<string, string> = {
	link: "O link de acesso é inválido ou expirou. Peça um novo abaixo.",
};

export default async function EntrarPage({
	searchParams,
}: {
	searchParams: Promise<{ voltar?: string; erro?: string }>;
}) {
	const { voltar, erro } = await searchParams;
	return (
		<main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
			<div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200">
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src="/logo.svg" alt="Rateio Solar" className="mb-3 h-12 w-12 rounded-xl" />
				<h1 className="text-xl font-bold text-gray-900">Entrar no Rateio Solar</h1>
				<p className="mt-1 mb-5 text-sm text-gray-600">
					Sem senha: mandamos um link de acesso para o seu e-mail. Na primeira vez, a conta é criada
					automaticamente.
				</p>
				<FormEntrar voltar={caminhoSeguro(voltar)} erro={erro ? ERROS[erro] : undefined} />
				<p className="mt-6 text-center text-sm text-gray-500">
					<Link href="/" className="underline hover:text-gray-700">
						Usar a calculadora sem conta
					</Link>
				</p>
			</div>
		</main>
	);
}
