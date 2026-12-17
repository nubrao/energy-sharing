import Link from "next/link";
import type { Metadata } from "next";
import { exigirLogin } from "@/lib/supabase/server";
import FormAcao from "@/components/portal/FormAcao";
import Campo from "@/components/portal/Campo";
import { criarGrupo } from "./actions";
import { PAPEL } from "@/lib/portal/formato";

export const metadata: Metadata = { title: "Meus grupos — Rateio Solar" };

export default async function GruposPage() {
	const { supabase, userId } = await exigirLogin();
	// quem foi convidado com este e-mail entra nos grupos agora (normalmente já aconteceu no login)
	await supabase.rpc("aceitar_convites");
	const { data: grupos, error } = await supabase
		.from("grupos")
		.select("id, nome, distribuidora, grupo_membros(papel, user_id), ciclos(count)")
		.order("created_at");

	return (
		<div className="space-y-8">
			<section>
				<h1 className="text-2xl font-bold text-gray-900">Meus grupos de rateio</h1>
				<p className="mt-1 text-sm text-gray-600">
					Um grupo reúne a casa com as placas (geradora) e as casas que recebem os créditos.
				</p>
				{error && <p className="mt-4 text-sm text-red-700">Não foi possível carregar os grupos.</p>}
				{grupos && grupos.length === 0 && (
					<p className="mt-4 rounded-lg bg-white p-4 text-sm text-gray-600 ring-1 ring-gray-200">
						Você ainda não participa de nenhum grupo. Crie o primeiro abaixo.
					</p>
				)}
				<ul className="mt-4 grid gap-3 sm:grid-cols-2">
					{grupos?.map((g) => {
						const papel = g.grupo_membros.find((m) => m.user_id === userId)?.papel;
						const nCiclos = g.ciclos[0]?.count ?? 0;
						return (
							<li key={g.id}>
								<Link
									href={`/grupos/${g.id}`}
									className="block rounded-xl bg-white p-4 ring-1 ring-gray-200 hover:ring-emerald-400"
								>
									<span className="font-semibold text-gray-900">{g.nome}</span>
									<span className="mt-1 block text-sm text-gray-600">
										{[g.distribuidora, `${nCiclos} ciclo${nCiclos === 1 ? "" : "s"}`, papel && PAPEL[papel]]
											.filter(Boolean)
											.join(" · ")}
									</span>
								</Link>
							</li>
						);
					})}
				</ul>
			</section>

			<section className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
				<h2 className="font-semibold text-gray-900">Novo grupo</h2>
				<FormAcao acao={criarGrupo} botao="Criar grupo" enviando="Criando…" className="mt-3">
					<div className="grid gap-3 sm:grid-cols-2">
						<Campo rotulo="Nome do grupo" name="nome" required maxLength={120} placeholder="Ex.: Casas da rua das Flores" />
						<Campo rotulo="Distribuidora (opcional)" name="distribuidora" maxLength={80} placeholder="Ex.: Celesc" />
					</div>
				</FormAcao>
			</section>
		</div>
	);
}
