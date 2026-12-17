import { describe, expect, it } from "vitest";
import { urlAnonima } from "../urlAnonima";

const ID = "11111111-2222-4333-8444-555555555555";

describe("urlAnonima", () => {
	it("troca os IDs de grupo e de ciclo", () => {
		expect(urlAnonima(`https://exemplo.test/grupos/${ID}/ciclos/${ID}`)).toBe(
			"https://exemplo.test/grupos/[id]/ciclos/[id]",
		);
	});

	it("tira parâmetros e âncora", () => {
		expect(urlAnonima(`https://exemplo.test/entrar?voltar=/grupos/${ID}#x`)).toBe("https://exemplo.test/entrar");
		expect(urlAnonima("https://exemplo.test/#x?y")).toBe("https://exemplo.test/");
	});

	it("não mexe em URL comum", () => {
		expect(urlAnonima("https://exemplo.test/grupos")).toBe("https://exemplo.test/grupos");
	});
});
