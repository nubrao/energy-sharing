#!/usr/bin/env node
/**
 * Servidor MCP (stdio) para o inversor Sofar via logger Solarman V5 na rede local.
 * Não usa nuvem (Solarman/SolarZ/Nian): fala direto com o stick Wi-Fi na porta 8899.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { criarHistorico, lerConfig } from "./config.js";
import { comLogger } from "./conexao.js";
import { lerSofar } from "./sofar.js";
import { descobrirTcp, descobrirUdp } from "./descobrir.js";

const server = new McpServer({ name: "sofar-inversor", version: "0.1.0" });

const json = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v, null, 2) }] });
const erro = (e: unknown) => ({
	isError: true,
	content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }],
});

server.registerTool(
	"descobrir_inversor",
	{
		description:
			"Procura loggers Wi-Fi Solarman/Sofar na rede local (broadcast UDP 48899; opcionalmente varre a porta TCP 8899). Retorna IP e número de série.",
		inputSchema: { varrerTcp: z.boolean().optional().describe("Também varrer a sub-rede /24 pela porta 8899 (mais lento)") },
	},
	async ({ varrerTcp }) => {
		try {
			const udp = await descobrirUdp();
			const tcp = varrerTcp ? await descobrirTcp() : [];
			return json({ encontrados: [...udp, ...tcp.filter((t) => !udp.some((u) => u.ip === t.ip))] });
		} catch (e) {
			return erro(e);
		}
	}
);

server.registerTool(
	"ler_status",
	{
		description:
			"Lê o inversor agora: estado, potência ativa, strings FV, geração de hoje e total (kWh). Também grava a leitura no histórico local.",
		inputSchema: {
			host: z
				.string()
				.optional()
				.describe("IP do logger (padrão: último IP encontrado ou SOFAR_HOST; se não responder, procura pelo número de série)"),
			serial: z.string().optional().describe("Número de série do logger (padrão: SOFAR_LOGGER_SN)"),
		},
	},
	async ({ host, serial }) => {
		try {
			const perfil = lerConfig().perfil;
			const r = await comLogger((c) => lerSofar(c, perfil), { host, serial });
			const leitura = r.resultado;
			criarHistorico().registrar(leitura.geracaoHojeKwh, leitura.geracaoTotalKwh);
			return json({ ...leitura, logger: { ip: r.host, redescoberto: r.redescoberto } });
		} catch (e) {
			return erro(e);
		}
	}
);

server.registerTool(
	"ler_registradores",
	{
		description:
			"Leitura bruta de registradores Modbus (função 0x03) para diagnóstico/mapeamento. Ex.: inicio 0x0684, quantidade 4.",
		inputSchema: {
			inicio: z.union([z.number().int(), z.string()]).describe("Endereço inicial (decimal ou 0x…)"),
			quantidade: z.number().int().min(1).max(100),
			host: z.string().optional(),
			serial: z.string().optional(),
		},
	},
	async ({ inicio, quantidade, host, serial }) => {
		try {
			const start = typeof inicio === "string" ? Number(inicio) : inicio;
			if (!Number.isInteger(start) || start < 0 || start > 0xffff) throw new Error("Endereço inválido");
			const { resultado: regs } = await comLogger((c) => c.readHolding(start, quantidade), { host, serial });
			return json(
				regs.map((v, i) => ({ endereco: `0x${(start + i).toString(16).padStart(4, "0")}`, valor: v }))
			);
		} catch (e) {
			return erro(e);
		}
	}
);

server.registerTool(
	"geracao_ciclo",
	{
		description:
			"Geração solar (kWh) no ciclo da fatura, a partir do histórico local. Informe as datas de leitura da fatura: soma do dia seguinte à leitura anterior até o dia da leitura atual.",
		inputSchema: {
			leituraAnterior: z.string().describe("Data da leitura anterior, dd/mm/aaaa (ex: 15/10/2026)"),
			leituraAtual: z.string().describe("Data da leitura atual, dd/mm/aaaa (ex: 16/11/2026)"),
		},
	},
	async ({ leituraAnterior, leituraAtual }) => {
		try {
			return json(criarHistorico().geracaoCiclo(leituraAnterior, leituraAtual));
		} catch (e) {
			return erro(e);
		}
	}
);

server.registerTool(
	"registrar_dia",
	{
		description:
			"Lança manualmente a geração de um dia no histórico (ex: valores copiados do app para dias sem coleta).",
		inputSchema: {
			data: z.string().describe("dd/mm/aaaa"),
			geracaoKwh: z.number().nonnegative(),
		},
	},
	async ({ data, geracaoKwh }) => {
		try {
			const [d, m, a] = data.split("/").map(Number);
			if (!d || !m || !a) throw new Error("Use dd/mm/aaaa");
			const dia = criarHistorico().registrar(geracaoKwh, 0, new Date(a, m - 1, d, 23, 59));
			return json(dia);
		} catch (e) {
			return erro(e);
		}
	}
);

const transport = new StdioServerTransport();
await server.connect(transport);
