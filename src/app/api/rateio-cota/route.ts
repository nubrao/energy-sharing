import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { calcularRateioCota } from "@/domain/cotaKwh";

/** Rateio por cota de geração em kWh com saldo por unidade (modelo principal). */
export async function POST(request: NextRequest) {
	try {
		const body = await request.json();
		return NextResponse.json(calcularRateioCota(body));
	} catch (error) {
		const message =
			error instanceof ZodError
				? (error.issues[0]?.message ?? "Dados inválidos")
				: error instanceof Error
					? error.message
					: "Erro interno";
		return NextResponse.json({ error: message }, { status: 400 });
	}
}
