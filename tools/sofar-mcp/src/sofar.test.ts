import { describe, it, expect, afterEach } from "vitest";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
	SolarmanV5Client,
	buildReadHolding,
	buildV5Frame,
	buildV5Response,
	crc16Modbus,
	parseReadResponse,
	takeV5Frame,
	ModbusError,
} from "./solarmanv5.js";
import { lerSofar } from "./sofar.js";
import { HistoricoStore } from "./historico.js";

const SERIAL = 1234567890;

describe("Modbus RTU", () => {
	it("CRC e quadro de leitura conhecidos (01 03 0000 0001 → 84 0A)", () => {
		expect(buildReadHolding(1, 0, 1).toString("hex")).toBe("010300000001840a");
	});

	it("decodifica resposta e rejeita CRC inválido / exceção", () => {
		const body = Buffer.from([1, 3, 4, 0x01, 0x02, 0x03, 0x04]);
		const ok = Buffer.concat([body, Buffer.alloc(2)]);
		ok.writeUInt16LE(crc16Modbus(body), 7);
		expect(parseReadResponse(ok, 1)).toEqual([0x0102, 0x0304]);

		const bad = Buffer.from(ok);
		bad[8] ^= 0xff;
		expect(() => parseReadResponse(bad, 1)).toThrow(/CRC/);

		const exc = Buffer.from([1, 0x83, 2, 0, 0]);
		expect(() => parseReadResponse(exc, 1)).toThrow(ModbusError);
	});
});

describe("Quadro Solarman V5", () => {
	it("monta requisição com cabeçalho, serial LE, checksum e byte final", () => {
		const f = buildV5Frame(SERIAL, 7, buildReadHolding(1, 0x0684, 4));
		expect(f[0]).toBe(0xa5);
		expect(f.readUInt16LE(1)).toBe(15 + 8);
		expect(f.readUInt16LE(3)).toBe(0x4510);
		expect(f[5]).toBe(7);
		expect(f.readUInt32LE(7)).toBe(SERIAL);
		expect(f[11]).toBe(0x02);
		expect(f.subarray(26, 34)).toEqual(buildReadHolding(1, 0x0684, 4));
		expect(f[f.length - 1]).toBe(0x15);
		const parsed = takeV5Frame(f)!;
		expect(parsed.frame.serial).toBe(SERIAL);
		expect(parsed.rest.length).toBe(0);
	});

	it("aguarda bytes faltantes e rejeita checksum errado", () => {
		const f = buildV5Frame(SERIAL, 1, buildReadHolding(1, 0, 1));
		expect(takeV5Frame(f.subarray(0, 20))).toBeUndefined();
		const bad = Buffer.from(f);
		bad[bad.length - 2] ^= 0xff;
		expect(() => takeV5Frame(bad)).toThrow(/Checksum/);
	});
});

// ─── Simulador de logger ──────────────────────────────────────────────────────

function respostaModbus(slave: number, regs: number[]): Buffer {
	const body = Buffer.alloc(3 + regs.length * 2);
	body[0] = slave;
	body[1] = 3;
	body[2] = regs.length * 2;
	regs.forEach((v, i) => body.writeUInt16BE(v, 3 + i * 2));
	const crc = Buffer.alloc(2);
	crc.writeUInt16LE(crc16Modbus(body));
	return Buffer.concat([body, crc]);
}

let servidor: net.Server | undefined;
afterEach(() => servidor?.close());

function simularLogger(registradores: Record<number, number>, opts: { heartbeatAntes?: boolean } = {}): Promise<number> {
	return new Promise((resolve) => {
		servidor = net.createServer((sock) => {
			sock.on("data", (data) => {
				const req = takeV5Frame(data)!.frame;
				const modbus = req.payload.subarray(15);
				const start = modbus.readUInt16BE(2);
				const count = modbus.readUInt16BE(4);
				const regs = Array.from({ length: count }, (_, i) => registradores[start + i] ?? 0);
				if (opts.heartbeatAntes) {
					// quadro qualquer com outro código de controle (o cliente deve ignorar)
					const hb = buildV5Response(req.serial, 0, Buffer.alloc(0));
					hb.writeUInt16LE(0x4710, 3);
					hb[hb.length - 2] = [...hb.subarray(1, hb.length - 2)].reduce((s, b) => (s + b) & 0xff, 0);
					sock.write(hb);
				}
				sock.write(buildV5Response(req.serial, req.seq, respostaModbus(1, regs)));
			});
		});
		servidor.listen(0, "127.0.0.1", () => resolve((servidor!.address() as net.AddressInfo).port));
	});
}

describe("Leitura Sofar G3 via simulador", () => {
	it("decodifica estado, potência, PV, geração de hoje e total", async () => {
		const port = await simularLogger(
			{
				0x0404: 2,
				0x0484: 6000, // 60,00 Hz
				0x0485: 512, // 5,12 kW
				0x0584: 3805, 0x0585: 712, 0x0586: 271, // PV1 380,5 V · 7,12 A · 2,71 kW
				0x0587: 3790, 0x0588: 640, 0x0589: 243, // PV2 379,0 V · 6,40 A · 2,43 kW
				0x0684: 0, 0x0685: 4312, // hoje 43,12 kWh
			},
			{ heartbeatAntes: true }
		);
		const client = new SolarmanV5Client({ host: "127.0.0.1", port, loggerSerial: SERIAL, timeoutMs: 2000 });
		const l = await lerSofar(client, "g3");
		expect(l.estado).toBe("gerando (rede)");
		expect(l.frequenciaHz).toBe(60);
		expect(l.potenciaAtivaW).toBe(5120);
		expect(l.pv[0]).toEqual({ tensaoV: 380.5, correnteA: 7.12, potenciaW: 2710 });
		expect(l.pv[1]).toEqual({ tensaoV: 379, correnteA: 6.4, potenciaW: 2430 });
		expect(l.geracaoHojeKwh).toBe(43.12);
	});

	it("strings FV com registradores reais do inversor (fim de tarde, 29/11/2026)", async () => {
		// Dump cru de 0x0580–0x058F lido do 7.5KTLM-G3-BR. Com o mapa antigo (0x0586)
		// saía PV1 = 0 V / 30,63 A; o bloco certo começa em 0x0584.
		const port = await simularLogger({
			0x0583: 1023,
			0x0584: 3063, 0x0585: 2, 0x0586: 0,
			0x0587: 2808, 0x0588: 4, 0x0589: 1,
		});
		const client = new SolarmanV5Client({ host: "127.0.0.1", port, loggerSerial: SERIAL, timeoutMs: 2000 });
		const l = await lerSofar(client, "g3");
		expect(l.pv[0]).toEqual({ tensaoV: 306.3, correnteA: 0.02, potenciaW: 0 });
		expect(l.pv[1]).toEqual({ tensaoV: 280.8, correnteA: 0.04, potenciaW: 10 });
	});

	it("contador total u32 (palavra alta primeiro, ×0,1 kWh)", async () => {
		const port = await simularLogger({ 0x0684: 0, 0x0685: 100, 0x0686: 0x0001, 0x0687: 0x81cd });
		const client = new SolarmanV5Client({ host: "127.0.0.1", port, loggerSerial: SERIAL, timeoutMs: 2000 });
		const l = await lerSofar(client, "g3");
		expect(l.geracaoTotalKwh).toBe(9876.5);
		expect(l.geracaoHojeKwh).toBe(1);
	});

	it("erro claro quando não há logger", async () => {
		const client = new SolarmanV5Client({ host: "127.0.0.1", port: 1, loggerSerial: SERIAL, timeoutMs: 500 });
		await expect(client.readHolding(0, 1)).rejects.toThrow(/Falha de conexão|Sem resposta/);
	});
});

describe("Histórico e geração do ciclo", () => {
	it("soma do dia seguinte à leitura anterior até a leitura atual", () => {
		const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sofar-")), "h.json");
		const h = new HistoricoStore(arq);
		h.registrar(40, 1000, new Date(2026, 9, 15, 18)); // 15/10 — não entra
		h.registrar(10, 1050, new Date(2026, 9, 16, 9));
		h.registrar(45.5, 1045.5, new Date(2026, 9, 16, 18)); // maior valor do dia vence
		h.registrar(50, 1095.5, new Date(2026, 9, 17, 18));
		const r = h.geracaoCiclo("15/10/2026", "17/10/2026");
		expect(r.inicio).toBe("2026-10-16");
		expect(r.dias).toBe(2);
		expect(r.geracaoKwh).toBe(95.5);
		expect(r.pelaDiferencaDoTotalKwh).toBe(95.5);
		expect(r.diasFaltando).toEqual([]);

		const lacuna = h.geracaoCiclo("15/10/2026", "19/10/2026");
		expect(lacuna.diasFaltando).toEqual(["2026-10-18", "2026-10-19"]);
	});
});
