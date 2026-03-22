/**
 * rateioHelpers.ts
 *
 * Utilitários matemáticos puros do motor de rateio solar.
 * Sem dependências de framework — seguro para uso em testes unitários.
 */

import type { ExtractUnit } from "@/domain/energySchemas";

/** Arredonda para 2 casas decimais (evita drift de ponto flutuante). */
export function r2(v: number): number {
	return Math.round(v * 100) / 100;
}

export function getStatus(vdt: number): ExtractUnit["status"] {
	if (vdt > 0) return "A_RECEBER";
	if (vdt < 0) return "A_PAGAR";
	return "NADA";
}

export function getDirecaoReceptora(vdt: number): ExtractUnit["direcao"] {
	if (vdt > 0) return "GERADORA_PARA_RECEPTORA";
	if (vdt < 0) return "RECEPTORA_PARA_GERADORA";
	return "NENHUMA";
}

export function getDirecaoGeradora(vdt: number): ExtractUnit["direcao"] {
	if (vdt > 0) return "RECEPTORAS_PARA_GERADORA";
	if (vdt < 0) return "GERADORA_PARA_RECEPTORAS";
	return "NENHUMA";
}
