/** Só aceita caminhos internos ("/grupos/..."), para o "voltar" não virar redirecionamento para outro site. */
export function caminhoSeguro(valor: string | null | undefined, padrao = "/grupos"): string {
	if (!valor || !valor.startsWith("/") || valor.startsWith("//") || valor.includes("\\")) return padrao;
	return valor;
}
