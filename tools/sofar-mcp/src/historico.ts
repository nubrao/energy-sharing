/**
 * Histórico local de leituras do inversor (arquivo JSON).
 *
 * O inversor só guarda "geração de hoje" e "geração total" — não guarda o
 * histórico diário. Por isso o coletor grava leituras periódicas e, para cada
 * dia, guardamos o maior "hoje" visto e o último contador total.
 *
 * Para o rateio, a geração de um ciclo da fatura é a soma dos dias do dia
 * seguinte à leitura anterior até o dia da leitura atual.
 */

import fs from "node:fs";
import path from "node:path";

export type Dia = {
	/** aaaa-mm-dd no fuso local */
	data: string;
	/** maior valor de "geração de hoje" visto no dia (kWh) */
	geracaoKwh: number;
	/** contador total do inversor na última leitura do dia (kWh) */
	totalKwh: number;
	ultimaLeitura: string;
};

export type Historico = { versao: 1; dias: Record<string, Dia> };

export function dataLocal(d: Date): string {
	const p = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Data e hora ISO 8601 no fuso do computador, com o deslocamento (ex.: 2026-12-16T12:13:58-03:00). */
export function isoLocal(d: Date): string {
	const p = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, "0");
	const off = -d.getTimezoneOffset();
	const sinal = off >= 0 ? "+" : "-";
	return (
		`${dataLocal(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}` +
		`${sinal}${p(off / 60)}:${p(off % 60)}`
	);
}

/** Aceita "dd/mm/aaaa" ou "aaaa-mm-dd" e devolve "aaaa-mm-dd". */
export function normalizarData(s: string): string {
	const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim());
	if (br) return `${br[3]}-${br[2]}-${br[1]}`;
	if (/^\d{4}-\d{2}-\d{2}$/.test(s.trim())) return s.trim();
	throw new Error(`Data inválida: "${s}" (use dd/mm/aaaa)`);
}

function somarDias(iso: string, n: number): string {
	const [a, m, d] = iso.split("-").map(Number);
	const dt = new Date(Date.UTC(a, m - 1, d + n));
	return dt.toISOString().slice(0, 10);
}

export class HistoricoStore {
	constructor(private readonly arquivo: string) {}

	ler(): Historico {
		try {
			return JSON.parse(fs.readFileSync(this.arquivo, "utf8")) as Historico;
		} catch {
			return { versao: 1, dias: {} };
		}
	}

	registrar(geracaoHojeKwh: number, totalKwh: number, quando = new Date()): Dia {
		const h = this.ler();
		const data = dataLocal(quando);
		const anterior = h.dias[data];
		const dia: Dia = {
			data,
			geracaoKwh: Math.max(anterior?.geracaoKwh ?? 0, geracaoHojeKwh),
			totalKwh: Math.max(anterior?.totalKwh ?? 0, totalKwh),
			ultimaLeitura: isoLocal(quando),
		};
		h.dias[data] = dia;
		fs.mkdirSync(path.dirname(this.arquivo), { recursive: true });
		const tmp = `${this.arquivo}.tmp`;
		fs.writeFileSync(tmp, JSON.stringify(h, null, 2));
		fs.renameSync(tmp, this.arquivo);
		return dia;
	}

	/**
	 * Geração no ciclo da fatura.
	 * @param leituraAnterior data da leitura anterior (o dia NÃO entra)
	 * @param leituraAtual data da leitura atual (o dia entra)
	 */
	geracaoCiclo(leituraAnterior: string, leituraAtual: string) {
		const ini = somarDias(normalizarData(leituraAnterior), 1);
		const fim = normalizarData(leituraAtual);
		if (fim < ini) throw new Error("A leitura atual deve ser depois da leitura anterior");
		const h = this.ler();
		const dias: Dia[] = [];
		const faltando: string[] = [];
		for (let d = ini; d <= fim; d = somarDias(d, 1)) {
			if (h.dias[d]) dias.push(h.dias[d]);
			else faltando.push(d);
		}
		const somaDiaria = Math.round(dias.reduce((s, d) => s + d.geracaoKwh, 0) * 100) / 100;

		// Conferência pelo contador total: total no fim do ciclo − total no fim do dia da leitura anterior
		const antes = h.dias[normalizarData(leituraAnterior)];
		const ultimo = h.dias[fim];
		const pelaDiferencaDoTotal =
			antes && ultimo ? Math.round((ultimo.totalKwh - antes.totalKwh) * 10) / 10 : null;

		return {
			inicio: ini,
			fim,
			dias: dias.length + faltando.length,
			diasComDados: dias.length,
			diasFaltando: faltando,
			geracaoKwh: somaDiaria,
			pelaDiferencaDoTotalKwh: pelaDiferencaDoTotal,
			porDia: dias.map((d) => ({ data: d.data, kwh: d.geracaoKwh })),
		};
	}
}
