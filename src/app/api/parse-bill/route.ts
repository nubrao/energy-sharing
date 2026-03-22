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
		const pdfParse = (await import("pdf-parse")).default;
		const arrayBuffer = await file.arrayBuffer();
		const parsed = await pdfParse(Buffer.from(arrayBuffer));
		text = parsed.text;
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

	// DEBUG TEMPORÁRIO: loga o texto extraído quando confidence é 0, para identificar o formato da fatura
	if (result.confidence === 0) {
		console.log("[parse-bill] texto extraído (primeiros 2000 chars):\n", text.slice(0, 2000));
	}

	if (!result.documentoValido) {
		return NextResponse.json(
			{ error: "O PDF não parece ser uma fatura de energia elétrica (não contém dados de consumo em kWh)." },
			{ status: 422 }
		);
	}

	return NextResponse.json(result);
}
