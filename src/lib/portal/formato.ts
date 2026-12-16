const kwhFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const kwh = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${kwhFmt.format(Number(n))} kWh`);
export const brl = (n: number | null | undefined) => (n === null || n === undefined ? "—" : brlFmt.format(Number(n)));
/** Valor para preencher um campo de formulário (vírgula decimal, sem milhar). */
export const campo = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export const PAPEL: Record<string, string> = { dono: "Dono", editor: "Editor", leitor: "Leitor" };
