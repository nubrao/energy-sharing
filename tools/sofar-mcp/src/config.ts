import os from "node:os";
import path from "node:path";
import { SolarmanV5Client } from "./solarmanv5.js";
import type { Perfil } from "./sofar.js";
import { HistoricoStore } from "./historico.js";

/**
 * Configuração por variáveis de ambiente:
 *   SOFAR_HOST        IP do logger na rede local (ex: 192.168.0.50)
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

export function criarCliente(over: Partial<{ host: string; serial: string }> = {}) {
	const { host, serialStr } = lerConfig(over);
	if (!host) throw new Error("Defina SOFAR_HOST (IP do logger). Use a ferramenta descobrir_inversor para encontrá-lo.");
	if (!serialStr || !/^\d+$/.test(serialStr))
		throw new Error("Defina SOFAR_LOGGER_SN com o número de série do logger (etiqueta 'SN:' no stick Wi-Fi).");
	return new SolarmanV5Client({
		host,
		loggerSerial: Number(serialStr),
		port: Number(process.env.SOFAR_PORT ?? 8899),
		slave: Number(process.env.SOFAR_SLAVE ?? 1),
	});
}

export function criarHistorico() {
	return new HistoricoStore(lerConfig().arquivo);
}
