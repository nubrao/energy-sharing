/**
 * Cliente do protocolo Solarman V5 (loggers Wi-Fi/LAN usados pela Sofar, Deye etc.).
 *
 * O logger aceita conexões TCP na porta 8899 da rede local e encapsula
 * requisições Modbus RTU em um quadro V5. A "autenticação" é apenas o número
 * de série do logger (impresso no stick: "SN:…").
 *
 * Quadro de requisição:
 *   A5 | len(u16 LE) | 10 45 | seq(u8) 00 | loggerSN(u32 LE)
 *   | 02 | 00 00 | 00000000 | 00000000 | 00000000 | <modbus RTU>
 *   | checksum(u8) | 15
 * Quadro de resposta:
 *   A5 | len | 10 15 | seq 00 | loggerSN | frameType(1) status(1) 3×u32 (12) | <modbus RTU> | cs | 15
 *   → o Modbus começa no byte 25.
 */

import net from "node:net";

const START = 0xa5;
const END = 0x15;
const CONTROL_REQUEST = 0x4510;
const CONTROL_RESPONSE = 0x1510;

// ─── Modbus RTU ───────────────────────────────────────────────────────────────

export function crc16Modbus(buf: Uint8Array): number {
	let crc = 0xffff;
	for (const b of buf) {
		crc ^= b;
		for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
	}
	return crc;
}

export function buildReadHolding(slave: number, start: number, count: number, fn = 0x03): Buffer {
	const f = Buffer.alloc(8);
	f[0] = slave;
	f[1] = fn;
	f.writeUInt16BE(start, 2);
	f.writeUInt16BE(count, 4);
	f.writeUInt16LE(crc16Modbus(f.subarray(0, 6)), 6);
	return f;
}

export class ModbusError extends Error {}

/** Decodifica a resposta de leitura (fn 0x03/0x04) e devolve os registradores (u16). */
export function parseReadResponse(frame: Buffer, slave: number, fn = 0x03): number[] {
	if (frame.length < 5) throw new ModbusError("Resposta Modbus curta demais");
	if (frame[1] === (fn | 0x80)) throw new ModbusError(`Exceção Modbus ${frame[2]} (registrador inválido ou não suportado)`);
	if (frame[0] !== slave || frame[1] !== fn) throw new ModbusError("Resposta Modbus inesperada (slave/função)");
	const n = frame[2];
	const total = 3 + n + 2;
	if (frame.length < total) throw new ModbusError("Resposta Modbus truncada");
	const crc = frame.readUInt16LE(3 + n);
	if (crc !== crc16Modbus(frame.subarray(0, 3 + n))) throw new ModbusError("CRC Modbus inválido");
	const regs: number[] = [];
	for (let i = 0; i < n; i += 2) regs.push(frame.readUInt16BE(3 + i));
	return regs;
}

// ─── Quadros V5 ───────────────────────────────────────────────────────────────

function checksum(frame: Buffer): number {
	let s = 0;
	for (let i = 1; i < frame.length - 2; i++) s = (s + frame[i]) & 0xff;
	return s;
}

export function buildV5Frame(loggerSerial: number, seq: number, modbus: Buffer): Buffer {
	const payloadLen = 15 + modbus.length;
	const f = Buffer.alloc(11 + payloadLen + 2);
	f[0] = START;
	f.writeUInt16LE(payloadLen, 1);
	f.writeUInt16LE(CONTROL_REQUEST, 3);
	f[5] = seq & 0xff;
	f[6] = 0x00;
	f.writeUInt32LE(loggerSerial >>> 0, 7);
	f[11] = 0x02; // frame type: inversor
	// bytes 12..25: sensor type (2) + 3 × u32 de tempo = zeros
	modbus.copy(f, 26);
	f[f.length - 2] = checksum(f);
	f[f.length - 1] = END;
	return f;
}

/** Monta um quadro de resposta (usado em testes e no simulador). */
export function buildV5Response(loggerSerial: number, seq: number, modbus: Buffer): Buffer {
	const payloadLen = 14 + modbus.length;
	const f = Buffer.alloc(11 + payloadLen + 2);
	f[0] = START;
	f.writeUInt16LE(payloadLen, 1);
	f.writeUInt16LE(CONTROL_RESPONSE, 3);
	f[5] = seq & 0xff;
	f.writeUInt32LE(loggerSerial >>> 0, 7);
	f[11] = 0x02;
	f[12] = 0x01;
	modbus.copy(f, 25);
	f[f.length - 2] = checksum(f);
	f[f.length - 1] = END;
	return f;
}

export type V5Frame = { control: number; seq: number; serial: number; payload: Buffer; raw: Buffer };

/**
 * Extrai um quadro V5 completo do início do buffer.
 * Retorna undefined se ainda faltam bytes; lança erro se o quadro for inválido.
 */
export function takeV5Frame(buf: Buffer): { frame: V5Frame; rest: Buffer } | undefined {
	const startIdx = buf.indexOf(START);
	if (startIdx < 0) return undefined;
	const b = buf.subarray(startIdx);
	if (b.length < 13) return undefined;
	const len = b.readUInt16LE(1);
	const total = 11 + len + 2;
	if (b.length < total) return undefined;
	const raw = b.subarray(0, total);
	if (raw[total - 1] !== END) throw new Error("Quadro V5 sem byte final 0x15");
	if (raw[total - 2] !== checksum(raw)) throw new Error("Checksum V5 inválido");
	return {
		frame: {
			control: raw.readUInt16LE(3),
			seq: raw[5],
			serial: raw.readUInt32LE(7),
			payload: raw.subarray(11, total - 2),
			raw,
		},
		rest: b.subarray(total),
	};
}

/** Modbus dentro do payload de resposta (após frameType, status e 3 × u32). */
export function modbusFromResponse(frame: V5Frame): Buffer {
	if (frame.payload.length < 14 + 5) {
		throw new Error(
			"O logger respondeu sem dados do inversor. Confira o número de série do logger e se o inversor está ligado (à noite ele desliga)."
		);
	}
	return frame.payload.subarray(14);
}

// ─── Cliente ──────────────────────────────────────────────────────────────────

export type SolarmanOptions = {
	host: string;
	loggerSerial: number;
	port?: number;
	slave?: number;
	timeoutMs?: number;
};

export class SolarmanV5Client {
	private seq = Math.floor(Math.random() * 255) + 1;
	constructor(private readonly opts: SolarmanOptions) {}

	/** Lê `count` registradores a partir de `start` (função 0x03). Faz até 2 tentativas. */
	async readHolding(start: number, count: number): Promise<number[]> {
		let lastErr: unknown;
		for (let attempt = 0; attempt < 2; attempt++) {
			try {
				return await this.readOnce(start, count);
			} catch (e) {
				lastErr = e;
				if (e instanceof ModbusError) throw e;
			}
		}
		throw lastErr;
	}

	private readOnce(start: number, count: number): Promise<number[]> {
		const { host, port = 8899, loggerSerial, slave = 1, timeoutMs = 8000 } = this.opts;
		this.seq = (this.seq % 255) + 1;
		const seq = this.seq;
		const request = buildV5Frame(loggerSerial, seq, buildReadHolding(slave, start, count));

		return new Promise((resolve, reject) => {
			const sock = net.createConnection({ host, port });
			let buf: Buffer = Buffer.alloc(0);
			let done = false;
			const finish = (err: unknown, regs?: number[]) => {
				if (done) return;
				done = true;
				clearTimeout(timer);
				sock.destroy();
				if (err) reject(err);
				else resolve(regs!);
			};
			const timer = setTimeout(
				() => finish(new Error(`Sem resposta de ${host}:${port} em ${timeoutMs} ms`)),
				timeoutMs
			);
			sock.on("connect", () => sock.write(request));
			sock.on("error", (e) => finish(new Error(`Falha de conexão com ${host}:${port}: ${e.message}`)));
			sock.on("data", (chunk) => {
				buf = Buffer.concat([buf, chunk]);
				try {
					for (;;) {
						const r = takeV5Frame(buf);
						if (!r) return;
						buf = r.rest;
						// Loggers mandam heartbeats/outros quadros sem pedir: ignora o que não for a resposta.
						if (r.frame.control !== CONTROL_RESPONSE) continue;
						const modbus = modbusFromResponse(r.frame);
						finish(null, parseReadResponse(modbus, slave));
						return;
					}
				} catch (e) {
					finish(e);
				}
			});
		});
	}
}
