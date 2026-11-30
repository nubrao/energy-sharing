/**
 * Descoberta de loggers Solarman/Sofar na rede local.
 *
 * Os loggers respondem a um broadcast UDP na porta 48899 com a mensagem
 * "WIFIKIT-214028-READ"; a resposta é "IP,MAC,NUMERO_DE_SERIE".
 * Como alternativa, varre a sub-rede procurando a porta TCP 8899 aberta.
 */

import dgram from "node:dgram";
import net from "node:net";
import os from "node:os";

export type LoggerEncontrado = { ip: string; mac?: string; serial?: string; via: "udp" | "tcp" };

const MENSAGENS = ["WIFIKIT-214028-READ", "HF-A11ASSISTHREAD"];

function broadcasts(): string[] {
	const out = new Set<string>(["255.255.255.255"]);
	for (const ifs of Object.values(os.networkInterfaces())) {
		for (const i of ifs ?? []) {
			if (i.family !== "IPv4" || i.internal) continue;
			const ip = i.address.split(".").map(Number);
			const mask = i.netmask.split(".").map(Number);
			out.add(ip.map((b, k) => (b & mask[k]) | (~mask[k] & 255)).join("."));
		}
	}
	return [...out];
}

export function descobrirUdp(timeoutMs = 3000): Promise<LoggerEncontrado[]> {
	return new Promise((resolve) => {
		const achados = new Map<string, LoggerEncontrado>();
		const sock = dgram.createSocket("udp4");
		sock.on("error", () => {
			sock.close();
			resolve([...achados.values()]);
		});
		sock.on("message", (msg, rinfo) => {
			const partes = msg.toString().trim().split(",");
			if (partes.length >= 3 && /^\d+$/.test(partes[2])) {
				achados.set(partes[0], { ip: partes[0], mac: partes[1], serial: partes[2], via: "udp" });
			} else if (!achados.has(rinfo.address)) {
				achados.set(rinfo.address, { ip: rinfo.address, via: "udp" });
			}
		});
		sock.bind(() => {
			sock.setBroadcast(true);
			for (const b of broadcasts()) for (const m of MENSAGENS) sock.send(m, 48899, b);
		});
		setTimeout(() => {
			sock.close();
			resolve([...achados.values()]);
		}, timeoutMs);
	});
}

function portaAberta(ip: string, porta: number, timeoutMs: number): Promise<boolean> {
	return new Promise((resolve) => {
		const s = net.createConnection({ host: ip, port: porta });
		const fim = (ok: boolean) => {
			s.destroy();
			resolve(ok);
		};
		s.setTimeout(timeoutMs, () => fim(false));
		s.on("connect", () => fim(true));
		s.on("error", () => fim(false));
	});
}

/** Varre as sub-redes /24 das interfaces locais procurando a porta 8899. */
export async function descobrirTcp(porta = 8899, timeoutMs = 600): Promise<LoggerEncontrado[]> {
	const alvos: string[] = [];
	for (const ifs of Object.values(os.networkInterfaces())) {
		for (const i of ifs ?? []) {
			if (i.family !== "IPv4" || i.internal) continue;
			const base = i.address.split(".").slice(0, 3).join(".");
			for (let h = 1; h < 255; h++) alvos.push(`${base}.${h}`);
		}
	}
	const achados: LoggerEncontrado[] = [];
	const lote = 64;
	for (let k = 0; k < alvos.length; k += lote) {
		const res = await Promise.all(alvos.slice(k, k + lote).map((ip) => portaAberta(ip, porta, timeoutMs)));
		res.forEach((ok, j) => ok && achados.push({ ip: alvos[k + j], via: "tcp" }));
	}
	return achados;
}
