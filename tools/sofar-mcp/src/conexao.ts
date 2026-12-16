/**
 * Conexão com o logger tolerante a troca de IP (DHCP).
 *
 * Ordem de tentativa:
 *   1. IP informado na chamada, senão o último IP em que o logger foi achado
 *      (cache em disco, ao lado do histórico), senão SOFAR_HOST.
 *   2. Se a conexão falhar (sem resposta / porta recusada), procura na rede um
 *      logger com o MESMO número de série (broadcast UDP) e tenta de novo no IP
 *      encontrado. O IP novo fica no cache para as próximas leituras.
 *
 * Erros Modbus (o logger respondeu, mas o inversor recusou o pedido) não
 * disparam a busca: o logger certo já foi encontrado.
 */

import fs from "node:fs";
import path from "node:path";
import { ModbusError, SolarmanV5Client } from "./solarmanv5.js";
import { descobrirUdp, type LoggerEncontrado } from "./descobrir.js";
import { lerConfig } from "./config.js";
import { isoLocal } from "./historico.js";

export type OpcoesConexao = {
	/** IP informado explicitamente (tem prioridade sobre cache e SOFAR_HOST) */
	host?: string;
	serial?: string;
	/** Substituíveis em testes */
	descobrir?: () => Promise<LoggerEncontrado[]>;
	criarCliente?: (host: string, serial: number) => SolarmanV5Client;
	/** Arquivo do cache de IP; null desliga o cache */
	cacheArquivo?: string | null;
};

export type ResultadoConexao<T> = {
	resultado: T;
	/** IP em que a leitura funcionou */
	host: string;
	/** true quando o IP veio da busca automática */
	redescoberto: boolean;
};

type Cache = { serial: string; host: string; atualizadoEm: string };

function arquivoCachePadrao(): string {
	return path.join(path.dirname(lerConfig().arquivo), "logger.json");
}

function lerCache(arquivo: string | null, serial: string): string | undefined {
	if (!arquivo) return undefined;
	try {
		const c = JSON.parse(fs.readFileSync(arquivo, "utf8")) as Cache;
		return c.serial === serial ? c.host : undefined;
	} catch {
		return undefined;
	}
}

function gravarCache(arquivo: string | null, serial: string, host: string) {
	if (!arquivo) return;
	try {
		fs.mkdirSync(path.dirname(arquivo), { recursive: true });
		const c: Cache = { serial, host, atualizadoEm: isoLocal(new Date()) };
		fs.writeFileSync(arquivo, JSON.stringify(c, null, 2));
	} catch {
		// cache é só otimização: falha ao gravar não impede a leitura
	}
}

function clientePadrao(host: string, serial: number) {
	return new SolarmanV5Client({
		host,
		loggerSerial: serial,
		port: Number(process.env.SOFAR_PORT ?? 8899),
		slave: Number(process.env.SOFAR_SLAVE ?? 1),
	});
}

/** Executa `operacao` no logger, procurando-o pelo número de série se o IP não responder. */
export async function comLogger<T>(
	operacao: (cliente: SolarmanV5Client) => Promise<T>,
	opcoes: OpcoesConexao = {}
): Promise<ResultadoConexao<T>> {
	const { serialStr, host: hostEnv } = lerConfig({ serial: opcoes.serial });
	if (!serialStr || !/^\d+$/.test(serialStr))
		throw new Error("Defina SOFAR_LOGGER_SN com o número de série do logger (etiqueta 'SN:' no stick Wi-Fi).");
	const serial = Number(serialStr);
	const criar = opcoes.criarCliente ?? clientePadrao;
	const descobrir = opcoes.descobrir ?? (() => descobrirUdp());
	const cacheArquivo = opcoes.cacheArquivo === undefined ? arquivoCachePadrao() : opcoes.cacheArquivo;

	const inicial = opcoes.host ?? lerCache(cacheArquivo, serialStr) ?? hostEnv;
	let erroInicial: unknown;
	if (inicial) {
		try {
			const resultado = await operacao(criar(inicial, serial));
			if (!opcoes.host) gravarCache(cacheArquivo, serialStr, inicial);
			return { resultado, host: inicial, redescoberto: false };
		} catch (e) {
			if (e instanceof ModbusError) throw e;
			erroInicial = e;
		}
	}

	const achados = await descobrir();
	const novo = achados.find((l) => l.serial === serialStr)?.ip;
	if (!novo || novo === inicial) {
		const motivo = inicial
			? `${erroInicial instanceof Error ? erroInicial.message : String(erroInicial)}. `
			: "Nenhum IP configurado (SOFAR_HOST). ";
		throw new Error(
			`${motivo}O logger ${serialStr} também não foi encontrado na rede` +
				(novo === inicial ? " em outro IP" : "") +
				". Se for noite, o inversor está desligado e isso é normal; senão, confira se este computador está na mesma rede do inversor."
		);
	}

	const resultado = await operacao(criar(novo, serial));
	gravarCache(cacheArquivo, serialStr, novo);
	return { resultado, host: novo, redescoberto: true };
}
