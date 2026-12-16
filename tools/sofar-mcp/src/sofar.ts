/**
 * Mapas de registradores Modbus dos inversores Sofar.
 *
 *  - "g3":     linha G3 (KTLM-G3, KTLX-G3, HYD-G3) — protocolo "novo", blocos 0x04xx/0x05xx/0x06xx.
 *              Mapa conferido em um 7.5KTLM-G3-BR.
 *  - "legacy": linha antiga KTL/KTL-X (logger LSW-3), registradores 0x0000–0x0027.
 *
 * Os endereços seguem as definições públicas usadas pela comunidade
 * (integração Solarman do Home Assistant). Se algum valor vier estranho, use a
 * ferramenta `ler_registradores` para conferir o bloco no seu inversor.
 */

import type { SolarmanV5Client } from "./solarmanv5.js";
import { isoLocal } from "./historico.js";

export type Perfil = "g3" | "legacy";

export type LeituraSofar = {
	perfil: Perfil;
	lidoEm: string;
	estado: string;
	potenciaAtivaW: number | null;
	geracaoHojeKwh: number;
	geracaoTotalKwh: number;
	pv: { tensaoV: number; correnteA: number; potenciaW: number }[];
	frequenciaHz: number | null;
};

const u32 = (hi: number, lo: number) => hi * 65536 + lo;
const s16 = (v: number) => (v > 0x7fff ? v - 0x10000 : v);
const r = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

const ESTADOS_G3: Record<number, string> = {
	0: "aguardando",
	1: "verificando",
	2: "gerando (rede)",
	3: "emergência",
	4: "falha recuperável",
	5: "falha permanente",
	6: "atualizando",
	7: "autocarga",
};
const ESTADOS_LEGACY: Record<number, string> = {
	0: "aguardando",
	1: "verificando",
	2: "gerando",
	3: "falha",
	4: "falha permanente",
};

export async function lerSofar(client: SolarmanV5Client, perfil: Perfil): Promise<LeituraSofar> {
	const lidoEm = isoLocal(new Date());
	if (perfil === "legacy") {
		const regs = await client.readHolding(0x0000, 0x28);
		return {
			perfil,
			lidoEm,
			estado: ESTADOS_LEGACY[regs[0x00]] ?? `código ${regs[0x00]}`,
			potenciaAtivaW: r(s16(regs[0x0c]) * 10, 0),
			geracaoHojeKwh: r(regs[0x19] * 0.01),
			geracaoTotalKwh: u32(regs[0x15], regs[0x16]),
			pv: [
				{ tensaoV: r(regs[0x06] * 0.1, 1), correnteA: r(regs[0x07] * 0.01), potenciaW: r(regs[0x0a] * 10, 0) },
				{ tensaoV: r(regs[0x08] * 0.1, 1), correnteA: r(regs[0x09] * 0.01), potenciaW: r(regs[0x0b] * 10, 0) },
			],
			frequenciaHz: r(regs[0x0e] * 0.01),
		};
	}

	// G3: três blocos curtos (o logger aceita bem leituras de até ~0x40 registradores)
	const estado = await client.readHolding(0x0404, 1);
	const rede = await client.readHolding(0x0484, 2); // 0x0484 frequência, 0x0485 potência ativa total
	const pv = await client.readHolding(0x0584, 6); // PV1 V/A/kW (0x0584–0x0586), PV2 (0x0587–0x0589)
	const energia = await client.readHolding(0x0684, 4); // hoje (u32 ×0,01) · total (u32 ×0,1)
	return {
		perfil,
		lidoEm,
		estado: ESTADOS_G3[estado[0]] ?? `código ${estado[0]}`,
		frequenciaHz: r(rede[0] * 0.01),
		potenciaAtivaW: r(s16(rede[1]) * 10, 0),
		pv: [
			{ tensaoV: r(pv[0] * 0.1, 1), correnteA: r(pv[1] * 0.01), potenciaW: r(pv[2] * 10, 0) },
			{ tensaoV: r(pv[3] * 0.1, 1), correnteA: r(pv[4] * 0.01), potenciaW: r(pv[5] * 10, 0) },
		],
		geracaoHojeKwh: r(u32(energia[0], energia[1]) * 0.01),
		geracaoTotalKwh: r(u32(energia[2], energia[3]) * 0.1, 1),
	};
}
