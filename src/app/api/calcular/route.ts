import { NextRequest, NextResponse } from "next/server";
import { calcularRateio } from "@/domain/rateio";
import { calculationInputSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
	try {
		const body = await request.json();
		const parsed = calculationInputSchema.safeParse(body);

		if (!parsed.success) {
			const message = parsed.error.issues[0]?.message ?? "Dados inválidos";
			return NextResponse.json({ error: message }, { status: 400 });
		}

		const result = calcularRateio(parsed.data);
		return NextResponse.json(result);
	} catch (error) {
		const message = error instanceof Error ? error.message : "Erro interno";
		return NextResponse.json({ error: message }, { status: 400 });
	}
}
