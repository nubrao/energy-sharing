import { describe, it, expect } from "vitest";
import { dataLocal, isoLocal } from "./historico.js";

describe("isoLocal: data e hora no fuso do computador", () => {
	it("formato ISO 8601 com deslocamento e o mesmo instante", () => {
		const d = new Date("2026-12-16T15:13:58.637Z");
		const s = isoLocal(d);
		expect(s).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/);
		expect(new Date(s).getTime()).toBe(Math.floor(d.getTime() / 1000) * 1000);
		expect(s.slice(0, 10)).toBe(dataLocal(d));
	});

	it("deslocamento igual ao do fuso do computador", () => {
		const d = new Date("2026-06-01T12:00:00Z");
		const off = -d.getTimezoneOffset();
		const esperado = `${off >= 0 ? "+" : "-"}${String(Math.trunc(Math.abs(off) / 60)).padStart(2, "0")}:${String(Math.abs(off) % 60).padStart(2, "0")}`;
		expect(isoLocal(d).slice(-6)).toBe(esperado);
	});
});
