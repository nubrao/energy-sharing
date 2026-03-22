import { NextRequest, NextResponse } from "next/server";
import { calculateEnergySharing, EnergyDataSchema } from "@/lib/energy-engine";

export async function POST(request: NextRequest) {
	try {
		const body = await request.json();
		const parsed = EnergyDataSchema.safeParse(body);

		if (!parsed.success) {
			const message = parsed.error.issues[0]?.message ?? "Dados inválidos";
			return NextResponse.json({ error: message }, { status: 400 });
		}

		const result = calculateEnergySharing(parsed.data);
		return NextResponse.json(result);
	} catch (error) {
		const message = error instanceof Error ? error.message : "Erro interno";
		return NextResponse.json({ error: message }, { status: 400 });
	}
}
