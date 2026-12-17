/** E-mail digitado → forma guardada no convite (minúsculas, sem espaços). Inválido → null. */
export function normalizarEmail(bruto: FormDataEntryValue | string | null | undefined): string | null {
	const v = String(bruto ?? "")
		.trim()
		.toLowerCase();
	if (v.length === 0 || v.length > 254) return null;
	return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : null;
}
