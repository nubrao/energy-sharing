import { describe, it, expect } from "vitest";
import { normalizarEmail } from "../email";

describe("normalizarEmail", () => {
	it("deixa em minúsculas e tira espaços", () => {
		expect(normalizarEmail("  Pessoa@Exemplo.TEST ")).toBe("pessoa@exemplo.test");
	});
	it.each(["", "sem-arroba", "a@b", "a b@exemplo.test", "a@@exemplo.test", null])("recusa %s", (v) => {
		expect(normalizarEmail(v)).toBeNull();
	});
});
