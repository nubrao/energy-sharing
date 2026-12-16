import os from "node:os";
import path from "node:path";
import type { Perfil } from "./sofar.js";
import { HistoricoStore } from "./historico.js";

/**
 * Configuração por variáveis de ambiente:
 *   SOFAR_HOST        IP inicial do logger (ex: 192.168.0.50). Opcional: se não
 *                     responder, o logger é procurado na rede pelo número de série.
 *   SOFAR_LOGGER_SN   número de série do logger ("SN:" no stick Wi-Fi)
 *   SOFAR_PORT        padrão 8899
 *   SOFAR_SLAVE       endereço Modbus do inversor, padrão 1
 *   SOFAR_PERFIL      g3 (padrão, KTLM-G3/KTLX-G3) | legacy (KTL-X antigo)
 *   SOFAR_DADOS       arquivo do histórico, padrão ~/.sofar-mcp/historico.json
 */
export function lerConfig(over: Partial<{ host: string; serial: string }> = {}) {
	const host = over.host ?? process.env.SOFAR_HOST;
	const serialStr = over.serial ?? process.env.SOFAR_LOGGER_SN;
	const perfil = (process.env.SOFAR_PERFIL ?? "g3") as Perfil;
	if (perfil !== "g3" && perfil !== "legacy") throw new Error("SOFAR_PERFIL deve ser g3 ou legacy");
	const arquivo = process.env.SOFAR_DADOS ?? path.join(os.homedir(), ".sofar-mcp", "historico.json");
	return { host, serialStr, perfil, arquivo };
}

export function criarHistorico() {
	return new HistoricoStore(lerConfig().arquivo);
}
