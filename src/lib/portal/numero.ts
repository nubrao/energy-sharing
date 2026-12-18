/**
 * Lê um número digitado no formato brasileiro ("1.234,56") ou com ponto ("1234.56").
 * Vazio → null. Texto que não é número → NaN (quem chama decide a mensagem).
 */
export function lerNumero(bruto: FormDataEntryValue | string | null | undefined): number | null {
	if (bruto === null || bruto === undefined) return null;
	let s = String(bruto).trim().replace(/\s/g, "").replace(/^R\$/i, "");
	if (s === "") return null;
	if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
	else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // "1.234" = mil duzentos e trinta e quatro
	const n = Number(s);
	return Number.isFinite(n) ? n : NaN;
}

/** Número para um campo de texto no formato brasileiro, sem separador de milhar: 0.68 → "0,68". */
export function numeroCampo(n: number): string {
	return String(n).replace(".", ",");
}

/** "2026-11-16" → "16/11/2026" */
export function dataBR(iso: string | null | undefined): string {
	if (!iso) return "—";
	const [a, m, d] = iso.slice(0, 10).split("-");
	return `${d}/${m}/${a}`;
}

/** "16/11/2026" → "2026-11-16" (o que o <input type="date"> e o banco usam). Inválida → null. */
export function dataISO(br: string | null | undefined): string | null {
	const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br?.trim() ?? "");
	return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Dia seguinte de uma data ISO (sem fuso). */
export function diaSeguinteISO(iso: string): string {
	const [a, m, d] = iso.split("-").map(Number);
	return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}
