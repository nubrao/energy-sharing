import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirLogin } from "@/lib/supabase/server";
import FormAcao from "@/components/portal/FormAcao";
import Campo from "@/components/portal/Campo";
import {
	alternarUnidade,
	cancelarConvite,
	convidarMembro,
	criarCiclo,
	criarUnidade,
	lancarAjuste,
	mudarPapel,
	removerMembro,
} from "../actions";
import { dataBR } from "@/lib/portal/numero";
import { kwh, PAPEL } from "@/lib/portal/formato";

const LIGACAO: Record<string, string> = { MONOFASICO: "Monofásica", BIFASICO: "Bifásica", TRIFASICO: "Trifásica" };
const seletor =
	"w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200";

export default async function GrupoPage({ params }: { params: Promise<{ grupoId: string }> }) {
	const { grupoId } = await params;
	if (!/^[0-9a-f-]{36}$/i.test(grupoId)) notFound();
	const { supabase, userId } = await exigirLogin();

	const [grupo, membro, unidades, ciclos, ajustes, membros, convites] = await Promise.all([
		supabase.from("grupos").select("id, nome, distribuidora").eq("id", grupoId).maybeSingle(),
		supabase.from("grupo_membros").select("papel").eq("grupo_id", grupoId).eq("user_id", userId).maybeSingle(),
		supabase.from("unidades").select("*").eq("grupo_id", grupoId).order("tipo").order("apelido"),
		supabase.from("ciclos").select("id, leitura_anterior, leitura_atual, dias, geracao_kwh, status").eq("grupo_id", grupoId).order("leitura_atual", { ascending: false }),
		supabase.from("ajustes_saldo").select("id, unidade_id, data, kwh, motivo").eq("grupo_id", grupoId).order("data"),
		supabase.rpc("membros_do_grupo", { p_grupo: grupoId }),
		// só o dono enxerga os convites (RLS); para os outros a lista volta vazia
		supabase.from("convites").select("id, email, papel").eq("grupo_id", grupoId).order("created_at"),
	]);
	if (!grupo.data) notFound();

	const papel = membro.data?.papel;
	const dono = papel === "dono";
	const editor = dono || papel === "editor";
	const listaUnidades = unidades.data ?? [];
	const listaCiclos = ciclos.data ?? [];
	const nomeUnidade = new Map(listaUnidades.map((u) => [u.id, u.apelido]));
	const ultimaLeitura = listaCiclos[0]?.leitura_atual ?? "";
	const temGeradora = listaUnidades.some((u) => u.tipo === "GERADORA" && u.ativa);

	return (
		<div className="space-y-8">
			<div>
				<Link href="/grupos" className="text-sm text-gray-500 hover:text-gray-800">
					← Meus grupos
				</Link>
				<h1 className="mt-1 text-2xl font-bold text-gray-900">{grupo.data.nome}</h1>
				<p className="text-sm text-gray-600">
					{[grupo.data.distribuidora, papel && `Você é ${PAPEL[papel].toLowerCase()}`].filter(Boolean).join(" · ")}
				</p>
			</div>

			{/* ─── ciclos ─── */}
			<section className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
				<h2 className="font-semibold text-gray-900">Ciclos de faturamento</h2>
				{listaCiclos.length === 0 ? (
					<p className="mt-2 text-sm text-gray-600">Nenhum ciclo ainda.</p>
				) : (
					<div className="mt-3 overflow-x-auto">
						<table className="w-full text-sm">
							<thead className="text-left text-gray-500">
								<tr>
									<th className="py-2 pr-4 font-medium">Período</th>
									<th className="py-2 pr-4 font-medium">Dias</th>
									<th className="py-2 pr-4 font-medium">Geração</th>
									<th className="py-2 font-medium">Situação</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-gray-100">
								{listaCiclos.map((c) => (
									<tr key={c.id}>
										<td className="py-2 pr-4">
											<Link href={`/grupos/${grupoId}/ciclos/${c.id}`} className="font-medium text-emerald-700 hover:underline">
												{dataBR(c.leitura_anterior)} → {dataBR(c.leitura_atual)}
											</Link>
										</td>
										<td className="py-2 pr-4">{c.dias}</td>
										<td className="py-2 pr-4">{kwh(c.geracao_kwh)}</td>
										<td className="py-2">
											<span
												className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.status === "fechado" ? "bg-gray-100 text-gray-700" : "bg-amber-100 text-amber-800"}`}
											>
												{c.status === "fechado" ? "Fechado" : "Em aberto"}
											</span>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
				{editor && (
					<FormAcao acao={criarCiclo} botao="Criar ciclo" enviando="Criando…" className="mt-5 border-t border-gray-100 pt-4">
						<input type="hidden" name="grupo_id" value={grupoId} />
						<p className="mb-3 text-sm text-gray-600">
							Use as datas de leitura da fatura da <strong>geradora</strong>. O ciclo vai do dia seguinte à leitura
							anterior até o dia da leitura atual.
						</p>
						<div className="grid gap-3 sm:grid-cols-3">
							<Campo rotulo="Leitura anterior" name="leitura_anterior" type="date" required defaultValue={ultimaLeitura} />
							<Campo rotulo="Leitura atual" name="leitura_atual" type="date" required />
							<Campo rotulo="Geração no período (kWh, opcional)" name="geracao_kwh" inputMode="decimal" placeholder="Ex.: 1.297" />
						</div>
					</FormAcao>
				)}
			</section>

			{/* ─── unidades ─── */}
			<section className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
				<h2 className="font-semibold text-gray-900">Unidades consumidoras</h2>
				{listaUnidades.length === 0 ? (
					<p className="mt-2 text-sm text-gray-600">Cadastre a geradora e pelo menos uma receptora.</p>
				) : (
					<ul className="mt-3 divide-y divide-gray-100">
						{listaUnidades.map((u) => (
							<li key={u.id} className={`flex flex-wrap items-center justify-between gap-3 py-2 ${u.ativa ? "" : "opacity-60"}`}>
								<div className="text-sm">
									<span className="font-medium text-gray-900">{u.apelido}</span>{" "}
									<span className="text-gray-500">
										·{" "}
										{[
											u.tipo === "GERADORA" ? "Geradora" : "Receptora",
											u.numero_uc && `UC ${u.numero_uc}`,
											u.tipo_ligacao && LIGACAO[u.tipo_ligacao],
											u.percentual_cota !== null ? `cota ${u.percentual_cota}%` : "cota igual",
											!u.ativa && "inativa",
										]
											.filter(Boolean)
											.join(" · ")}
									</span>
								</div>
								{dono && (
									<FormAcao acao={alternarUnidade} botao={u.ativa ? "Desativar" : "Reativar"} enviando="…" variante="secundario">
										<input type="hidden" name="grupo_id" value={grupoId} />
										<input type="hidden" name="unidade_id" value={u.id} />
										<input type="hidden" name="ativa" value={String(!u.ativa)} />
									</FormAcao>
								)}
							</li>
						))}
					</ul>
				)}
				{dono && (
					<FormAcao acao={criarUnidade} botao="Adicionar unidade" enviando="Adicionando…" className="mt-5 border-t border-gray-100 pt-4">
						<input type="hidden" name="grupo_id" value={grupoId} />
						<div className="grid gap-3 sm:grid-cols-3">
							<Campo rotulo="Apelido" name="apelido" required maxLength={60} placeholder="Ex.: Casa 1" />
							<label className="block">
								<span className="mb-1 block text-xs font-medium text-gray-700">Tipo</span>
								<select name="tipo" className={seletor} defaultValue={temGeradora ? "RECEPTORA" : "GERADORA"}>
									<option value="GERADORA">Geradora (tem as placas)</option>
									<option value="RECEPTORA">Receptora</option>
								</select>
							</label>
							<Campo rotulo="Número da UC (opcional)" name="numero_uc" maxLength={30} inputMode="numeric" />
							<label className="block">
								<span className="mb-1 block text-xs font-medium text-gray-700">Ligação (opcional)</span>
								<select name="tipo_ligacao" className={seletor} defaultValue="">
									<option value="">Não sei</option>
									<option value="MONOFASICO">Monofásica</option>
									<option value="BIFASICO">Bifásica</option>
									<option value="TRIFASICO">Trifásica</option>
								</select>
							</label>
							<Campo
								rotulo="Cota da geração (%, opcional)"
								name="percentual_cota"
								inputMode="decimal"
								dica="Vazio = partes iguais. Se usar, preencha em todas e some 100%."
							/>
						</div>
					</FormAcao>
				)}
			</section>

			{/* ─── saldos ─── */}
			<section className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
				<h2 className="font-semibold text-gray-900">Saldo inicial e ajustes</h2>
				<p className="mt-1 text-sm text-gray-600">
					Depois do primeiro ciclo fechado, o saldo de cada casa passa sozinho de um ciclo para o outro. Use isto só
					para o saldo que cada casa já tinha antes de começar a usar o portal, ou para correções.
				</p>
				{(ajustes.data ?? []).length > 0 && (
					<ul className="mt-3 divide-y divide-gray-100 text-sm">
						{ajustes.data!.map((a) => (
							<li key={a.id} className="py-2">
								{dataBR(a.data)} · {nomeUnidade.get(a.unidade_id) ?? "?"} · {a.kwh > 0 ? "+" : ""}
								{kwh(a.kwh)} · <span className="text-gray-500">{a.motivo}</span>
							</li>
						))}
					</ul>
				)}
				{dono && listaUnidades.length > 0 && (
					<FormAcao acao={lancarAjuste} botao="Lançar ajuste" enviando="Lançando…" className="mt-4 border-t border-gray-100 pt-4">
						<input type="hidden" name="grupo_id" value={grupoId} />
						<div className="grid gap-3 sm:grid-cols-4">
							<label className="block">
								<span className="mb-1 block text-xs font-medium text-gray-700">Unidade</span>
								<select name="unidade_id" className={seletor} required>
									{listaUnidades.filter((u) => u.ativa).map((u) => (
										<option key={u.id} value={u.id}>
											{u.apelido}
										</option>
									))}
								</select>
							</label>
							<Campo
								rotulo="Data"
								name="data"
								type="date"
								required
								defaultValue={listaCiclos.at(-1)?.leitura_anterior ?? ""}
								dica="Entra no primeiro ciclo que começa nesta data ou depois."
							/>
							<Campo rotulo="kWh (negativo para tirar)" name="kwh" inputMode="decimal" required />
							<Campo rotulo="Motivo" name="motivo" required maxLength={200} defaultValue="Saldo inicial" />
						</div>
					</FormAcao>
				)}
			</section>

			{/* ─── pessoas ─── */}
			<section className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
				<h2 className="font-semibold text-gray-900">Pessoas com acesso</h2>
				<p className="mt-1 text-sm text-gray-600">
					Dono: pode tudo. Editor: lança faturas e calcula. Leitor: só vê.
				</p>
				<ul className="mt-3 divide-y divide-gray-100">
					{(membros.data ?? []).map((m) => {
						const eu = m.user_id === userId;
						return (
							<li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 py-2">
								<div className="text-sm">
									<span className="font-medium text-gray-900">{m.email}</span>
									{eu && <span className="text-gray-500"> (você)</span>}{" "}
									<span className="text-gray-500">· {PAPEL[m.papel]}</span>
								</div>
								<div className="flex flex-wrap items-start gap-2">
									{dono && (
										<FormAcao acao={mudarPapel} botao="Mudar papel" enviando="…" variante="secundario" className="flex items-end gap-2">
											<input type="hidden" name="grupo_id" value={grupoId} />
											<input type="hidden" name="user_id" value={m.user_id} />
											<select name="papel" defaultValue={m.papel} aria-label={`Papel de ${m.email}`} className={seletor}>
												<option value="dono">Dono</option>
												<option value="editor">Editor</option>
												<option value="leitor">Leitor</option>
											</select>
										</FormAcao>
									)}
									{(dono || eu) && (
										<FormAcao acao={removerMembro} botao={eu ? "Sair do grupo" : "Remover"} enviando="…" variante="perigo">
											<input type="hidden" name="grupo_id" value={grupoId} />
											<input type="hidden" name="user_id" value={m.user_id} />
										</FormAcao>
									)}
								</div>
							</li>
						);
					})}
				</ul>
				{dono && (convites.data ?? []).length > 0 && (
					<>
						<h3 className="mt-5 text-sm font-semibold text-gray-900">Convites pendentes</h3>
						<ul className="mt-2 divide-y divide-gray-100">
							{convites.data!.map((c) => (
								<li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
									<span className="text-sm">
										<span className="font-medium text-gray-900">{c.email}</span>{" "}
										<span className="text-gray-500">· {PAPEL[c.papel]} · ainda não entrou</span>
									</span>
									<FormAcao acao={cancelarConvite} botao="Cancelar convite" enviando="…" variante="secundario">
										<input type="hidden" name="grupo_id" value={grupoId} />
										<input type="hidden" name="convite_id" value={c.id} />
									</FormAcao>
								</li>
							))}
						</ul>
					</>
				)}
				{dono && (
					<FormAcao acao={convidarMembro} botao="Convidar" enviando="Convidando…" className="mt-5 border-t border-gray-100 pt-4">
						<input type="hidden" name="grupo_id" value={grupoId} />
						<div className="grid gap-3 sm:grid-cols-3">
							<div className="sm:col-span-2">
								<Campo rotulo="E-mail" name="email" type="email" required maxLength={254} placeholder="pessoa@exemplo.com" />
							</div>
							<label className="block">
								<span className="mb-1 block text-xs font-medium text-gray-700">Papel</span>
								<select name="papel" className={seletor} defaultValue="leitor">
									<option value="leitor">Leitor (só vê)</option>
									<option value="editor">Editor (lança faturas)</option>
									<option value="dono">Dono (pode tudo)</option>
								</select>
							</label>
						</div>
						<p className="mt-2 text-xs text-gray-500">
							Não mandamos e-mail de convite: avise a pessoa para entrar no portal com esse e-mail. O grupo aparece
							para ela assim que entrar.
						</p>
					</FormAcao>
				)}
			</section>
		</div>
	);
}
