"use server";

/**
 * Ações do portal (gravam no banco com a sessão de quem está logado).
 * As regras de acesso (RLS) e de negócio ficam no banco; aqui só validamos o
 * formulário e traduzimos as respostas.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { calcularRateioCota } from "@/domain/cotaKwh";
import { exigirLogin } from "@/lib/supabase/server";
import { lerNumero } from "@/lib/portal/numero";
import { mensagemErro } from "@/lib/portal/erros";
import { normalizarEmail } from "@/lib/portal/email";
import { montarEntrada, paraGravar } from "@/lib/portal/rateioCiclo";
import type { Enums } from "@/lib/database.types";

export type Estado = { ok: boolean; mensagem: string; avisos?: string[] } | null;

class ErroCampo extends Error {}

function texto(form: FormData, campo: string, rotulo: string, obrigatorio = false, max = 200): string | null {
	const v = form.get(campo)?.toString().trim() ?? "";
	if (!v) {
		if (obrigatorio) throw new ErroCampo(`Preencha ${rotulo}.`);
		return null;
	}
	if (v.length > max) throw new ErroCampo(`${rotulo} é longo demais (máx. ${max} caracteres).`);
	return v;
}

function numero(
	form: FormData,
	campo: string,
	rotulo: string,
	{ obrigatorio = false, min, positivo = false }: { obrigatorio?: boolean; min?: number; positivo?: boolean } = {},
): number | null {
	const n = lerNumero(form.get(campo));
	if (n === null) {
		if (obrigatorio) throw new ErroCampo(`Preencha ${rotulo}.`);
		return null;
	}
	if (Number.isNaN(n)) throw new ErroCampo(`${rotulo}: digite só números (ex.: 1.234,56).`);
	if (positivo && n <= 0) throw new ErroCampo(`${rotulo} precisa ser maior que zero.`);
	if (min !== undefined && n < min) throw new ErroCampo(`${rotulo} não pode ser menor que ${min}.`);
	return n;
}

function data(form: FormData, campo: string, rotulo: string, obrigatorio = false): string | null {
	const v = form.get(campo)?.toString().trim() ?? "";
	if (!v) {
		if (obrigatorio) throw new ErroCampo(`Preencha ${rotulo}.`);
		return null;
	}
	if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new ErroCampo(`${rotulo}: data inválida.`);
	return v;
}

function uuid(form: FormData, campo: string): string {
	const v = form.get(campo)?.toString() ?? "";
	if (!/^[0-9a-f-]{36}$/i.test(v)) throw new ErroCampo("Formulário inválido. Recarregue a página.");
	return v;
}

/** Roda a ação e transforma erro de formulário em mensagem. */
async function executar(fn: () => Promise<Estado>): Promise<Estado> {
	try {
		return await fn();
	} catch (e) {
		if (e instanceof ErroCampo) return { ok: false, mensagem: e.message };
		throw e; // inclui o redirect() do Next, que precisa subir
	}
}

// ─── grupos ──────────────────────────────────────────────────────────────────

export async function criarGrupo(_: Estado, form: FormData): Promise<Estado> {
	let novoId = "";
	const r = await executar(async () => {
		const { supabase } = await exigirLogin();
		const { data: g, error } = await supabase
			.from("grupos")
			.insert({
				nome: texto(form, "nome", "o nome do grupo", true, 120)!,
				distribuidora: texto(form, "distribuidora", "a distribuidora", false, 80),
			})
			.select("id")
			.single();
		if (error || !g) return { ok: false, mensagem: mensagemErro(error) };
		novoId = g.id;
		return { ok: true, mensagem: "Grupo criado." };
	});
	if (novoId) redirect(`/grupos/${novoId}`);
	return r;
}

// ─── unidades ────────────────────────────────────────────────────────────────

export async function criarUnidade(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const tipo = form.get("tipo") === "GERADORA" ? "GERADORA" : "RECEPTORA";
		const ligacao = form.get("tipo_ligacao")?.toString() || null;
		const { error } = await supabase.from("unidades").insert({
			grupo_id: grupoId,
			apelido: texto(form, "apelido", "o apelido", true, 60)!,
			numero_uc: texto(form, "numero_uc", "o número da UC", false, 30),
			tipo,
			tipo_ligacao: (ligacao as Enums<"tipo_ligacao"> | null) ?? null,
			percentual_cota: numero(form, "percentual_cota", "O percentual da cota", { positivo: true }),
		});
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		revalidatePath(`/grupos/${grupoId}`);
		return { ok: true, mensagem: "Unidade adicionada." };
	});
}

export async function alternarUnidade(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const ativa = form.get("ativa") === "true";
		const { error, count } = await supabase
			.from("unidades")
			.update({ ativa }, { count: "exact" })
			.eq("id", uuid(form, "unidade_id"));
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		if (!count) return { ok: false, mensagem: "Só o dono do grupo pode mudar as unidades." };
		revalidatePath(`/grupos/${grupoId}`);
		return { ok: true, mensagem: ativa ? "Unidade reativada." : "Unidade desativada." };
	});
}

export async function lancarAjuste(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const kwh = numero(form, "kwh", "O saldo (kWh)", { obrigatorio: true })!;
		if (kwh === 0) return { ok: false, mensagem: "O ajuste não pode ser zero." };
		const { error } = await supabase.from("ajustes_saldo").insert({
			grupo_id: grupoId,
			unidade_id: uuid(form, "unidade_id"),
			data: data(form, "data", "a data", true)!,
			kwh,
			motivo: texto(form, "motivo", "o motivo", true, 200)!,
		});
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		revalidatePath(`/grupos/${grupoId}`);
		return { ok: true, mensagem: "Ajuste de saldo lançado." };
	});
}

// ─── ciclos ──────────────────────────────────────────────────────────────────

export async function criarCiclo(_: Estado, form: FormData): Promise<Estado> {
	let destino = "";
	const r = await executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const { data: c, error } = await supabase
			.from("ciclos")
			.insert({
				grupo_id: grupoId,
				leitura_anterior: data(form, "leitura_anterior", "a leitura anterior", true)!,
				leitura_atual: data(form, "leitura_atual", "a leitura atual", true)!,
				geracao_kwh: numero(form, "geracao_kwh", "A geração", { positivo: true }),
			})
			.select("id")
			.single();
		if (error || !c) return { ok: false, mensagem: mensagemErro(error) };
		destino = `/grupos/${grupoId}/ciclos/${c.id}`;
		return { ok: true, mensagem: "Ciclo criado." };
	});
	if (destino) redirect(destino);
	return r;
}

export async function salvarCiclo(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const cicloId = uuid(form, "ciclo_id");
		const { error, count } = await supabase
			.from("ciclos")
			.update(
				{
					geracao_kwh: numero(form, "geracao_kwh", "A geração", { positivo: true }),
					valor_kwh_credito: numero(form, "valor_kwh_credito", "O valor do kWh", { positivo: true }),
					saldo_distribuidora_kwh: numero(form, "saldo_distribuidora_kwh", "O saldo da distribuidora", { min: 0 }),
				},
				{ count: "exact" },
			)
			.eq("id", cicloId);
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		if (!count) return { ok: false, mensagem: "Você não tem permissão para editar este ciclo." };
		revalidatePath(`/grupos/${grupoId}/ciclos/${cicloId}`);
		return { ok: true, mensagem: "Dados do ciclo salvos." };
	});
}

export async function salvarFatura(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const cicloId = uuid(form, "ciclo_id");
		const confianca = numero(form, "confianca", "A confiança", { min: 0 });
		const { error } = await supabase.from("faturas").upsert(
			{
				grupo_id: grupoId,
				ciclo_id: cicloId,
				unidade_id: uuid(form, "unidade_id"),
				consumo_kwh: numero(form, "consumo_kwh", "O consumo", { min: 0 }),
				injecao_kwh: numero(form, "injecao_kwh", "A energia injetada", { min: 0 }),
				creditos_compensados_kwh: numero(form, "creditos_compensados_kwh", "Os créditos compensados", { min: 0 }) ?? 0,
				tarifa_credito_kwh: numero(form, "tarifa_credito_kwh", "A tarifa do crédito", { positivo: true }),
				energia_faturada_kwh: numero(form, "energia_faturada_kwh", "A energia faturada", { min: 0 }),
				valor_fatura: numero(form, "valor_fatura", "O valor da fatura", { min: 0 }) ?? 0,
				cosip: numero(form, "cosip", "A COSIP", { min: 0 }) ?? 0,
				multas_juros: numero(form, "multas_juros", "Multas e juros", { min: 0 }) ?? 0,
				credito_saldo_kwh: numero(form, "credito_saldo_kwh", "O saldo de créditos", { min: 0 }),
				credito_anterior_kwh: numero(form, "credito_anterior_kwh", "O saldo anterior de créditos", { min: 0 }),
				leitura_anterior: data(form, "leitura_anterior", "a leitura anterior"),
				leitura_atual: data(form, "leitura_atual", "a leitura atual"),
				confianca: confianca === null ? null : Math.min(confianca, 1),
				editado_manualmente: form.get("editado_manualmente") === "true",
			},
			{ onConflict: "ciclo_id,unidade_id" },
		);
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		revalidatePath(`/grupos/${grupoId}/ciclos/${cicloId}`);
		return { ok: true, mensagem: "Fatura salva." };
	});
}

export async function calcularCiclo(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const cicloId = uuid(form, "ciclo_id");

		const [ciclo, unidades, faturas, saldos] = await Promise.all([
			supabase.from("ciclos").select("geracao_kwh, valor_kwh_credito, saldo_distribuidora_kwh, status").eq("id", cicloId).single(),
			supabase.from("unidades").select("id, apelido, tipo, percentual_cota, ativa").eq("grupo_id", grupoId).order("tipo").order("apelido"),
			supabase
				.from("faturas")
				.select("unidade_id, injecao_kwh, creditos_compensados_kwh, tarifa_credito_kwh, valor_fatura, cosip, multas_juros, credito_saldo_kwh")
				.eq("ciclo_id", cicloId),
			supabase.rpc("saldo_inicial_kwh", { p_ciclo_id: cicloId }),
		]);
		const erro = ciclo.error ?? unidades.error ?? faturas.error ?? saldos.error;
		if (erro || !ciclo.data) return { ok: false, mensagem: mensagemErro(erro, "Não foi possível ler o ciclo.") };
		if (ciclo.data.status === "fechado") return { ok: false, mensagem: "Ciclo fechado: reabra para recalcular." };

		const m = montarEntrada(ciclo.data, unidades.data ?? [], faturas.data ?? [], saldos.data ?? []);
		if (!m.ok) return { ok: false, mensagem: `Para calcular, falta: ${m.faltando.join("; ")}.` };

		let resultado;
		try {
			resultado = calcularRateioCota(m.entrada);
		} catch (e) {
			const msg =
				e && typeof e === "object" && "issues" in e
					? ((e as { issues: { message: string }[] }).issues[0]?.message ?? "Dados inválidos")
					: e instanceof Error
						? e.message
						: "Dados inválidos";
			return { ok: false, mensagem: `Não foi possível calcular: ${msg}` };
		}

		const g = paraGravar(resultado);
		const { error } = await supabase.rpc("gravar_rateio", {
			p_ciclo_id: cicloId,
			p_resultados: g.resultados,
			p_transferencias: g.transferencias,
		});
		if (error) return { ok: false, mensagem: mensagemErro(error, "Não foi possível gravar o resultado.") };
		revalidatePath(`/grupos/${grupoId}/ciclos/${cicloId}`);
		return { ok: true, mensagem: "Rateio calculado.", avisos: resultado.warnings };
	});
}

export async function mudarStatusCiclo(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const cicloId = uuid(form, "ciclo_id");
		const status = form.get("status") === "fechado" ? "fechado" : "rascunho";
		const { error, count } = await supabase.from("ciclos").update({ status }, { count: "exact" }).eq("id", cicloId);
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		if (!count) return { ok: false, mensagem: "Você não tem permissão para mudar este ciclo." };
		revalidatePath(`/grupos/${grupoId}`);
		revalidatePath(`/grupos/${grupoId}/ciclos/${cicloId}`);
		return {
			ok: true,
			mensagem: status === "fechado" ? "Ciclo fechado. Os saldos passam para o próximo ciclo." : "Ciclo reaberto.",
		};
	});
}

export async function apagarCiclo(_: Estado, form: FormData): Promise<Estado> {
	let destino = "";
	const r = await executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		if (form.get("confirmo") !== "sim") return { ok: false, mensagem: "Marque a confirmação para apagar o ciclo." };
		const { error, count } = await supabase.from("ciclos").delete({ count: "exact" }).eq("id", uuid(form, "ciclo_id"));
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		if (!count) return { ok: false, mensagem: "Você não tem permissão para apagar este ciclo." };
		destino = `/grupos/${grupoId}`;
		return { ok: true, mensagem: "Ciclo apagado." };
	});
	if (destino) redirect(destino);
	return r;
}

// ─── pessoas com acesso ──────────────────────────────────────────────────────

const PAPEIS = ["dono", "editor", "leitor"] as const;

function papel(form: FormData): Enums<"papel_membro"> {
	const v = form.get("papel")?.toString();
	if (!PAPEIS.includes(v as Enums<"papel_membro">)) throw new ErroCampo("Escolha o papel.");
	return v as Enums<"papel_membro">;
}

export async function convidarMembro(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const email = normalizarEmail(form.get("email"));
		if (!email) throw new ErroCampo("Digite um e-mail válido.");
		const { data: membros } = await supabase.rpc("membros_do_grupo", { p_grupo: grupoId });
		if (membros?.some((m) => m.email.toLowerCase() === email))
			return { ok: false, mensagem: "Essa pessoa já participa do grupo." };
		const { error } = await supabase.from("convites").insert({ grupo_id: grupoId, email, papel: papel(form) });
		if (error)
			return {
				ok: false,
				mensagem: error.code === "23505" ? "Esse e-mail já tem um convite pendente." : mensagemErro(error),
			};
		revalidatePath(`/grupos/${grupoId}`);
		return { ok: true, mensagem: `Convite criado. Avise ${email} para entrar no portal com esse e-mail.` };
	});
}

export async function cancelarConvite(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const { error, count } = await supabase.from("convites").delete({ count: "exact" }).eq("id", uuid(form, "convite_id"));
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		if (!count) return { ok: false, mensagem: "Só o dono do grupo pode cancelar convites." };
		revalidatePath(`/grupos/${grupoId}`);
		return { ok: true, mensagem: "Convite cancelado." };
	});
}

export async function mudarPapel(_: Estado, form: FormData): Promise<Estado> {
	return executar(async () => {
		const { supabase } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const { error, count } = await supabase
			.from("grupo_membros")
			.update({ papel: papel(form) }, { count: "exact" })
			.eq("grupo_id", grupoId)
			.eq("user_id", uuid(form, "user_id"));
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		if (!count) return { ok: false, mensagem: "Só o dono do grupo pode mudar papéis." };
		revalidatePath(`/grupos/${grupoId}`);
		return { ok: true, mensagem: "Papel alterado." };
	});
}

export async function removerMembro(_: Estado, form: FormData): Promise<Estado> {
	let sair = false;
	const r = await executar(async () => {
		const { supabase, userId } = await exigirLogin();
		const grupoId = uuid(form, "grupo_id");
		const alvo = uuid(form, "user_id");
		const { error, count } = await supabase
			.from("grupo_membros")
			.delete({ count: "exact" })
			.eq("grupo_id", grupoId)
			.eq("user_id", alvo);
		if (error) return { ok: false, mensagem: mensagemErro(error) };
		if (!count) return { ok: false, mensagem: "Só o dono do grupo pode remover pessoas." };
		sair = alvo === userId;
		revalidatePath(`/grupos/${grupoId}`);
		return { ok: true, mensagem: "Pessoa removida do grupo." };
	});
	if (sair) redirect("/grupos");
	return r;
}
