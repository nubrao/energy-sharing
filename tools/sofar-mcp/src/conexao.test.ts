import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { comLogger } from "./conexao.js";
import { ModbusError, type SolarmanV5Client } from "./solarmanv5.js";
import type { LoggerEncontrado } from "./descobrir.js";

const SERIAL = "1234567890";
const tmp: string[] = [];

function cacheTemp() {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sofar-conexao-"));
	tmp.push(dir);
	return path.join(dir, "logger.json");
}

/** Cliente falso: só o IP `online` responde; os demais falham como porta fechada. */
function rede(online: string, opts: { modbusErro?: boolean } = {}) {
	const tentados: string[] = [];
	const criarCliente = (host: string) => {
		tentados.push(host);
		return { host } as unknown as SolarmanV5Client;
	};
	const operacao = async (c: SolarmanV5Client) => {
		const host = (c as unknown as { host: string }).host;
		if (host !== online) throw new Error(`Falha de conexão com ${host}:8899: connect ECONNREFUSED`);
		if (opts.modbusErro) throw new ModbusError("Exceção Modbus 2");
		return `leitura de ${host}`;
	};
	return { tentados, criarCliente, operacao };
}

const achou = (...l: LoggerEncontrado[]) => async () => l;

afterEach(() => {
	for (const d of tmp.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

describe("comLogger: busca do logger pelo número de série", () => {
	it("usa o IP configurado quando ele responde, sem procurar na rede", async () => {
		const r = rede("10.0.0.5");
		let buscou = false;
		const res = await comLogger(r.operacao, {
			host: "10.0.0.5",
			serial: SERIAL,
			criarCliente: r.criarCliente,
			descobrir: async () => ((buscou = true), []),
			cacheArquivo: null,
		});
		expect(res).toEqual({ resultado: "leitura de 10.0.0.5", host: "10.0.0.5", redescoberto: false });
		expect(buscou).toBe(false);
	});

	it("IP mudou: acha o logger pelo número de série, tenta de novo e grava no cache", async () => {
		const r = rede("10.0.0.19");
		const cache = cacheTemp();
		const res = await comLogger(r.operacao, {
			host: "10.0.0.20",
			serial: SERIAL,
			criarCliente: r.criarCliente,
			descobrir: achou({ ip: "10.0.0.7", serial: "999", via: "udp" }, { ip: "10.0.0.19", serial: SERIAL, via: "udp" }),
			cacheArquivo: cache,
		});
		expect(res).toEqual({ resultado: "leitura de 10.0.0.19", host: "10.0.0.19", redescoberto: true });
		expect(r.tentados).toEqual(["10.0.0.20", "10.0.0.19"]);
		expect(JSON.parse(fs.readFileSync(cache, "utf8"))).toMatchObject({ serial: SERIAL, host: "10.0.0.19" });
	});

	it("próxima leitura começa pelo IP do cache, não pelo configurado", async () => {
		const r = rede("10.0.0.19");
		const cache = cacheTemp();
		fs.writeFileSync(cache, JSON.stringify({ serial: SERIAL, host: "10.0.0.19" }));
		const anterior = process.env.SOFAR_HOST;
		process.env.SOFAR_HOST = "10.0.0.20";
		try {
			const res = await comLogger(r.operacao, {
				serial: SERIAL,
				criarCliente: r.criarCliente,
				descobrir: achou(),
				cacheArquivo: cache,
			});
			expect(res.host).toBe("10.0.0.19");
			expect(r.tentados).toEqual(["10.0.0.19"]);
		} finally {
			if (anterior === undefined) delete process.env.SOFAR_HOST;
			else process.env.SOFAR_HOST = anterior;
		}
	});

	it("cache de outro logger (número de série diferente) é ignorado", async () => {
		const r = rede("10.0.0.20");
		const cache = cacheTemp();
		fs.writeFileSync(cache, JSON.stringify({ serial: "555", host: "10.0.0.33" }));
		const anterior = process.env.SOFAR_HOST;
		process.env.SOFAR_HOST = "10.0.0.20";
		try {
			const res = await comLogger(r.operacao, { serial: SERIAL, criarCliente: r.criarCliente, descobrir: achou(), cacheArquivo: cache });
			expect(r.tentados).toEqual(["10.0.0.20"]);
			expect(res.redescoberto).toBe(false);
		} finally {
			if (anterior === undefined) delete process.env.SOFAR_HOST;
			else process.env.SOFAR_HOST = anterior;
		}
	});

	it("sem IP configurado: procura direto na rede", async () => {
		const r = rede("10.0.0.19");
		const anterior = process.env.SOFAR_HOST;
		delete process.env.SOFAR_HOST;
		try {
			const res = await comLogger(r.operacao, {
				serial: SERIAL,
				criarCliente: r.criarCliente,
				descobrir: achou({ ip: "10.0.0.19", serial: SERIAL, via: "udp" }),
				cacheArquivo: null,
			});
			expect(res).toMatchObject({ host: "10.0.0.19", redescoberto: true });
		} finally {
			if (anterior !== undefined) process.env.SOFAR_HOST = anterior;
		}
	});

	it("logger fora da rede (noite): erro explica que pode ser normal", async () => {
		const r = rede("ninguém");
		await expect(
			comLogger(r.operacao, { host: "10.0.0.20", serial: SERIAL, criarCliente: r.criarCliente, descobrir: achou(), cacheArquivo: null })
		).rejects.toThrow(/ECONNREFUSED.*não foi encontrado na rede.*noite/s);
	});

	it("erro Modbus não dispara busca: o logger certo respondeu", async () => {
		const r = rede("10.0.0.20", { modbusErro: true });
		let buscou = false;
		await expect(
			comLogger(r.operacao, {
				host: "10.0.0.20",
				serial: SERIAL,
				criarCliente: r.criarCliente,
				descobrir: async () => ((buscou = true), []),
				cacheArquivo: null,
			})
		).rejects.toThrow(ModbusError);
		expect(buscou).toBe(false);
	});

	it("sem número de série configurado: erro claro", async () => {
		const anterior = process.env.SOFAR_LOGGER_SN;
		delete process.env.SOFAR_LOGGER_SN;
		try {
			await expect(comLogger(async () => 1, { cacheArquivo: null })).rejects.toThrow(/SOFAR_LOGGER_SN/);
		} finally {
			if (anterior !== undefined) process.env.SOFAR_LOGGER_SN = anterior;
		}
	});
});
