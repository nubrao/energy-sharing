/** Erro do Supabase/PostgREST reduzido ao que interessa. */
export type ErroBanco = { code?: string; message?: string; details?: string | null } | null | undefined;

const RESTRICOES: [RegExp, string][] = [
	[/ciclos_sem_sobreposicao/, "Já existe um ciclo que cobre parte desse período."],
	[/unidades_uma_geradora_ativa/, "O grupo já tem uma unidade geradora ativa."],
	[/unidades_grupo_id_numero_uc_key/, "Essa UC já está cadastrada no grupo."],
	[/faturas_ciclo_id_unidade_id_key/, "Essa unidade já tem fatura neste ciclo."],
	[/ciclos_check|leitura_atual/, "A leitura atual precisa ser depois da anterior, com no máximo 62 dias de ciclo."],
	[/percentual_cota/, "O percentual da cota deve ficar entre 0 e 100."],
];

/** Traduz o erro do banco para uma frase que a pessoa entende. */
export function mensagemErro(erro: ErroBanco, padrao = "Não foi possível salvar. Tente de novo."): string {
	if (!erro) return padrao;
	const texto = `${erro.message ?? ""} ${erro.details ?? ""}`;
	// Regras do portal (raise exception … check_violation) já vêm em português.
	if (erro.code === "23514" && !/violates check constraint/i.test(texto)) return erro.message ?? padrao;
	if (erro.code === "42501" || /row-level security/i.test(texto))
		return "Você não tem permissão para fazer isso neste grupo.";
	for (const [re, msg] of RESTRICOES) if (re.test(texto)) return msg;
	if (erro.code === "23505") return "Esse registro já existe.";
	if (erro.code === "23514") return "Algum valor está fora do permitido. Confira os campos.";
	if (erro.code === "P0002") return erro.message ?? padrao;
	return padrao;
}
