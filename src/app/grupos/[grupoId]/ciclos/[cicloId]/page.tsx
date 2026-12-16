import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirLogin } from "@/lib/supabase/server";
import FormAcao from "@/components/portal/FormAcao";
import Campo from "@/components/portal/Campo";
import FormFatura from "./FormFatura";
import { apagarCiclo, calcularCiclo, mudarStatusCiclo, salvarCiclo } from "@/app/grupos/actions";
import { dataBR } from "@/lib/portal/numero";
import { brl, campo, kwh } from "@/lib/portal/formato";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function CicloPage({ params }: { params: Promise<{ grupoId: string; cicloId: string }> }) {
	const { grupoId, cicloId } = await params;
	if (!UUID.test(grupoId) || !UUID.test(cicloId)) notFound();
	const { supabase, userId } = await exigirLogin();

	const [ciclo, grupo, membro, unidades, faturas, resultados, transferencias, saldos] = await Promise.all([
		supabase.from("ciclos").select("*").eq("id", cicloId).eq("grupo_id", grupoId).maybeSingle(),
		supabase.from("grupos").select("nome").eq("id", grupoId).maybeSingle(),
		supabase.from("grupo_membros").select("papel").eq("grupo_id", grupoId).eq("user_id", userId).maybeSingle(),
		supabase.from("unidades").select("id, apelido, tipo, numero_uc, ativa").eq("grupo_id", grupoId).order("tipo").order("apelido"),
		supabase.from("faturas").select("*").eq("ciclo_id", cicloId),
		supabase.from("resultados").select("*").eq("ciclo_id", cicloId),
		supabase.from("transferencias").select("*").eq("ciclo_id", cicloId),
		supabase.rpc("saldo_inicial_kwh", { p_ciclo_id: cicloId }),
	]);
	if (!ciclo.data || !grupo.data) notFound();

	const c = ciclo.data;
	const papel = membro.data?.papel;
	const editor = papel === "dono" || papel === "editor";
	const fechado = c.status === "fechado";
	const bloqueado = fechado || !editor;

	const faturaDe = new Map((faturas.data ?? []).map((f) => [f.unidade_id, f]));
	// unidades ativas + inativas que já têm fatura neste ciclo
	const lista = (unidades.data ?? []).filter((u) => u.ativa || faturaDe.has(u.id));
	const nome = new Map((unidades.data ?? []).map((u) => [u.id, u.apelido]));
	const saldoAnterior = new Map((saldos.data ?? []).map((s) => [s.unidade_id, s.saldo_anterior_kwh]));
	const res = (resultados.data ?? []).slice().sort((a, b) => (nome.get(a.unidade_id) ?? "").localeCompare(nome.get(b.unidade_id) ?? ""));

	const calculadoEm = c.calculado_em ? new Date(c.calculado_em).getTime() : 0;
	const desatualizado =
		res.length > 0 &&
		(new Date(c.updated_at).getTime() > calculadoEm + 1000 ||
			(faturas.data ?? []).some((f) => new Date(f.updated_at).getTime() > calculadoEm + 1000));
	const saldosFaturas = (faturas.data ?? []).filter((f) => f.credito_saldo_kwh !== null);
	const somaSaldos = saldosFaturas.reduce((t, f) => t + Number(f.credito_saldo_kwh), 0);
	const tarifaGeradora = (faturas.data ?? []).find((f) => f.tarifa_credito_kwh !== null)?.tarifa_credito_kwh ?? null;

	return (
		<div className="space-y-6">
			<div>
				<Link href={`/grupos/${grupoId}`} className="text-sm text-gray-500 hover:text-gray-800">
					← {grupo.data.nome}
				</Link>
				<div className="mt-1 flex flex-wrap items-center gap-3">
					<h1 className="text-2xl font-bold text-gray-900">
						Ciclo {dataBR(c.leitura_anterior)} → {dataBR(c.leitura_atual)}
					</h1>
					<span
						className={`rounded-full px-2 py-0.5 text-xs font-medium ${fechado ? "bg-gray-100 text-gray-700" : "bg-amber-100 text-amber-800"}`}
					>
						{fechado ? "Fechado" : "Em aberto"}
					</span>
				</div>
				<p className="text-sm text-gray-600">{c.dias} dias</p>
				{fechado && (
					<p className="mt-2 rounded-lg bg-gray-100 p-3 text-sm text-gray-700">
						Ciclo fechado: os saldos finais já são o saldo anterior do próximo ciclo. Para corrigir, reabra (só o
						ciclo mais recente pode ser reaberto).
					</p>
				)}
			</div>

			{/* ─── dados do ciclo ─── */}
			<section className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
				<h2 className="font-semibold text-gray-900">Geração e crédito</h2>
				<FormAcao acao={salvarCiclo} botao="Salvar" className="mt-3">
					<input type="hidden" name="grupo_id" value={grupoId} />
					<input type="hidden" name="ciclo_id" value={cicloId} />
					<fieldset disabled={bloqueado} className="grid gap-3 sm:grid-cols-3">
						<Campo
							rotulo="Geração no período (kWh)"
							name="geracao_kwh"
							inputMode="decimal"
							defaultValue={campo(c.geracao_kwh)}
							dica="Do app do inversor, entre as duas leituras."
						/>
						<Campo
							rotulo="Valor do kWh de crédito (R$)"
							name="valor_kwh_credito"
							inputMode="decimal"
							defaultValue={campo(c.valor_kwh_credito)}
							placeholder={tarifaGeradora ? `${campo(tarifaGeradora)} (da fatura)` : ""}
							dica="Vazio = usa o da fatura (TE + TUSD compensadas)."
						/>
						<Campo
							rotulo="Saldo de créditos na distribuidora (kWh)"
							name="saldo_distribuidora_kwh"
							inputMode="decimal"
							defaultValue={campo(c.saldo_distribuidora_kwh)}
							placeholder={saldosFaturas.length ? `${campo(somaSaldos)} (das faturas)` : ""}
							dica="Vazio = soma do saldo das faturas. Só para conferência."
						/>
					</fieldset>
				</FormAcao>
			</section>

			{/* ─── faturas ─── */}
			<section className="space-y-3">
				<h2 className="font-semibold text-gray-900">Faturas</h2>
				{lista.length === 0 && (
					<p className="text-sm text-gray-600">
						Cadastre as unidades na <Link href={`/grupos/${grupoId}`} className="underline">página do grupo</Link>.
					</p>
				)}
				{lista.map((u) => {
					const f = faturaDe.get(u.id);
					return (
						<FormFatura
							key={u.id}
							grupoId={grupoId}
							cicloId={cicloId}
							unidade={u}
							temFatura={Boolean(f)}
							bloqueado={bloqueado}
							periodo={{ anterior: c.leitura_anterior, atual: c.leitura_atual }}
							inicial={{
								consumo_kwh: campo(f?.consumo_kwh),
								injecao_kwh: campo(f?.injecao_kwh),
								creditos_compensados_kwh: campo(f?.creditos_compensados_kwh),
								tarifa_credito_kwh: campo(f?.tarifa_credito_kwh),
								energia_faturada_kwh: campo(f?.energia_faturada_kwh),
								valor_fatura: campo(f?.valor_fatura),
								cosip: campo(f?.cosip),
								multas_juros: campo(f?.multas_juros),
								credito_saldo_kwh: campo(f?.credito_saldo_kwh),
								leitura_anterior: f?.leitura_anterior ?? "",
								leitura_atual: f?.leitura_atual ?? "",
							}}
						/>
					);
				})}
			</section>

			{/* ─── rateio ─── */}
			<section className="rounded-xl bg-white p-5 ring-1 ring-gray-200">
				<h2 className="font-semibold text-gray-900">Rateio</h2>
				{!res.length && (
					<p className="mt-2 text-sm text-gray-600">
						Saldo anterior de cada casa (vem do último ciclo fechado e dos ajustes):{" "}
						{lista
							.filter((u) => u.ativa)
							.map((u) => `${u.apelido} ${kwh(saldoAnterior.get(u.id) ?? 0)}`)
							.join(" · ") || "—"}
					</p>
				)}
				{desatualizado && !fechado && (
					<p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
						Algum dado mudou depois do último cálculo. Calcule de novo antes de fechar.
					</p>
				)}

				{res.length > 0 && (
					<div className="mt-3 overflow-x-auto">
						<table className="w-full text-sm">
							<thead className="text-left text-gray-500">
								<tr>
									<th className="py-2 pr-3 font-medium">Unidade</th>
									<th className="py-2 pr-3 font-medium">Cota</th>
									<th className="py-2 pr-3 font-medium">Usou</th>
									<th className="py-2 pr-3 font-medium">Saldo anterior</th>
									<th className="py-2 pr-3 font-medium">Saldo final</th>
									<th className="py-2 pr-3 font-medium">Acerto</th>
									<th className="py-2 font-medium">Custo final</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-gray-100">
								{res.map((r) => (
									<tr key={r.unidade_id}>
										<td className="py-2 pr-3 font-medium text-gray-900">{nome.get(r.unidade_id)}</td>
										<td className="py-2 pr-3">
											{kwh(r.cota_kwh)} <span className="text-gray-500">({r.percentual_cota}%)</span>
										</td>
										<td className="py-2 pr-3">{kwh(r.uso_solar_kwh)}</td>
										<td className="py-2 pr-3">{kwh(r.saldo_anterior_kwh)}</td>
										<td className={`py-2 pr-3 font-medium ${r.saldo_final_kwh < 0 ? "text-red-700" : "text-gray-900"}`}>
											{kwh(r.saldo_final_kwh)}
										</td>
										<td
											className={`py-2 pr-3 ${r.status === "A_RECEBER" ? "text-emerald-700" : r.status === "A_PAGAR" ? "text-red-700" : "text-gray-600"}`}
										>
											{r.status === "NADA"
												? "—"
												: `${r.status === "A_RECEBER" ? "recebe" : "paga"} ${brl(Math.abs(r.transferencia_liquida))}`}
										</td>
										<td className="py-2">{brl(r.custo_final)}</td>
									</tr>
								))}
							</tbody>
						</table>
						{(transferencias.data ?? []).length > 0 ? (
							<ul className="mt-4 space-y-1 text-sm">
								{transferencias.data!.map((t) => (
									<li key={t.id}>
										<strong>{nome.get(t.de_unidade_id)}</strong> paga <strong>{brl(t.valor)}</strong> para{" "}
										<strong>{nome.get(t.para_unidade_id)}</strong> ({kwh(t.kwh)} comprados)
									</li>
								))}
							</ul>
						) : (
							<p className="mt-4 text-sm text-gray-700">Ninguém precisa pagar ninguém neste ciclo.</p>
						)}
					</div>
				)}

				{editor && (
					<div className="mt-5 flex flex-wrap gap-6 border-t border-gray-100 pt-4">
						{!fechado && (
							<FormAcao acao={calcularCiclo} botao={res.length ? "Calcular de novo" : "Calcular rateio"} enviando="Calculando…">
								<input type="hidden" name="grupo_id" value={grupoId} />
								<input type="hidden" name="ciclo_id" value={cicloId} />
							</FormAcao>
						)}
						{!fechado && res.length > 0 && !desatualizado && (
							<FormAcao acao={mudarStatusCiclo} botao="Fechar ciclo" enviando="Fechando…" variante="secundario">
								<input type="hidden" name="grupo_id" value={grupoId} />
								<input type="hidden" name="ciclo_id" value={cicloId} />
								<input type="hidden" name="status" value="fechado" />
							</FormAcao>
						)}
						{fechado && (
							<FormAcao acao={mudarStatusCiclo} botao="Reabrir ciclo" enviando="Reabrindo…" variante="secundario">
								<input type="hidden" name="grupo_id" value={grupoId} />
								<input type="hidden" name="ciclo_id" value={cicloId} />
								<input type="hidden" name="status" value="rascunho" />
							</FormAcao>
						)}
					</div>
				)}
			</section>

			{editor && !fechado && (
				<section className="rounded-xl bg-white p-5 ring-1 ring-red-100">
					<h2 className="font-semibold text-gray-900">Apagar ciclo</h2>
					<FormAcao acao={apagarCiclo} botao="Apagar este ciclo" enviando="Apagando…" variante="perigo" className="mt-2">
						<input type="hidden" name="grupo_id" value={grupoId} />
						<input type="hidden" name="ciclo_id" value={cicloId} />
						<label className="flex items-center gap-2 text-sm text-gray-700">
							<input type="checkbox" name="confirmo" value="sim" /> Entendo que as faturas e o rateio deste ciclo serão
							apagados.
						</label>
					</FormAcao>
				</section>
			)}
		</div>
	);
}
