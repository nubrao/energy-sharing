import { type NextRequest, NextResponse } from "next/server";
import { parseEnergyBill } from "@/domain/parseEnergyBill";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
	let formData: FormData;
	try {
		formData = await req.formData();
	} catch {
		return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
	}

	const file = formData.get("file");
	if (!(file instanceof File)) {
		return NextResponse.json({ error: "Nenhum arquivo enviado" }, { status: 400 });
	}

	if (file.type !== "application/pdf") {
		return NextResponse.json({ error: "O arquivo deve ser um PDF" }, { status: 400 });
	}

	// Limit: 10 MB
	if (file.size > 10 * 1024 * 1024) {
		return NextResponse.json({ error: "Arquivo muito grande (máx. 10 MB)" }, { status: 413 });
	}

	let text: string;
	try {
		// Polyfill DOMMatrix para ambientes Node.js sem APIs de browser (ex.: Vercel serverless)
		if (typeof globalThis.DOMMatrix === "undefined") {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(globalThis as any).DOMMatrix = class DOMMatrix {
				a = 1; b = 0; c = 0; d = 1; e = 0; f = 0;
				m11 = 1; m12 = 0; m13 = 0; m14 = 0;
				m21 = 0; m22 = 1; m23 = 0; m24 = 0;
				m31 = 0; m32 = 0; m33 = 1; m34 = 0;
				m41 = 0; m42 = 0; m43 = 0; m44 = 1;
				is2D = true; isIdentity = true;
				constructor(init?: number[] | string) {
					if (Array.isArray(init) && init.length === 6) {
						[this.a, this.b, this.c, this.d, this.e, this.f] = init;
						this.m11 = this.a; this.m12 = this.b;
						this.m21 = this.c; this.m22 = this.d;
						this.m41 = this.e; this.m42 = this.f;
					}
				}
				multiply(m: DOMMatrix) {
					return new DOMMatrix([
						this.a * m.a + this.c * m.b, this.b * m.a + this.d * m.b,
						this.a * m.c + this.c * m.d, this.b * m.c + this.d * m.d,
						this.a * m.e + this.c * m.f + this.e, this.b * m.e + this.d * m.f + this.f,
					]);
				}
				translate(tx = 0, ty = 0) { return this.multiply(new DOMMatrix([1, 0, 0, 1, tx, ty])); }
				scale(sx = 1, sy = sx) { return this.multiply(new DOMMatrix([sx, 0, 0, sy, 0, 0])); }
				inverse() {
					const det = this.a * this.d - this.b * this.c;
					if (!det) return new DOMMatrix();
					return new DOMMatrix([
						this.d / det, -this.b / det, -this.c / det, this.a / det,
						(this.c * this.f - this.d * this.e) / det, (this.b * this.e - this.a * this.f) / det,
					]);
				}
				transformPoint(p: { x?: number; y?: number }) {
					return {
						x: (p.x ?? 0) * this.a + (p.y ?? 0) * this.c + this.e,
						y: (p.x ?? 0) * this.b + (p.y ?? 0) * this.d + this.f,
					};
				}
				toString() { return `matrix(${this.a},${this.b},${this.c},${this.d},${this.e},${this.f})`; }
				static fromMatrix(m: { a: number; b: number; c: number; d: number; e: number; f: number }) {
					return new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]);
				}
				static fromFloat32Array(arr: Float32Array) { return new DOMMatrix(Array.from(arr)); }
				static fromFloat64Array(arr: Float64Array) { return new DOMMatrix(Array.from(arr)); }
			};
		}

		// Import lazy para evitar crash de inicialização de módulo em ambiente serverless
		const { PDFParse } = await import("pdf-parse");
		PDFParse.setWorker("");

		const arrayBuffer = await file.arrayBuffer();
		const data = new Uint8Array(arrayBuffer);
		const parser = new PDFParse({ data });
		const result = await parser.getText();
		text = result.text;
	} catch (e) {
		const msg = e instanceof Error ? e.message : String(e);
		console.error("[parse-bill] PDF parse error:", msg);
		return NextResponse.json(
			{ error: "Não foi possível ler o PDF. Verifique se o arquivo não está protegido por senha.", detail: msg },
			{ status: 422 }
		);
	}

	if (!text.trim()) {
		return NextResponse.json(
			{ error: "O PDF não contém texto legível (pode ser uma imagem escaneada)." },
			{ status: 422 }
		);
	}

	const result = parseEnergyBill(text);

	if (!result.documentoValido) {
		return NextResponse.json(
			{ error: "O PDF não parece ser uma fatura de energia elétrica (não contém dados de consumo em kWh)." },
			{ status: 422 }
		);
	}

	return NextResponse.json(result);
}
