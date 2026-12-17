import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/caminho";

/** Destino do link de acesso enviado por e-mail: troca o código pela sessão (cookies). */
export async function GET(request: NextRequest) {
	const { searchParams } = request.nextUrl;
	const code = searchParams.get("code");
	const tokenHash = searchParams.get("token_hash");
	const type = searchParams.get("type") as EmailOtpType | null;
	const destino = new URL(caminhoSeguro(searchParams.get("voltar")), request.nextUrl.origin);

	const supabase = await createClient();
	let ok = false;
	if (code) {
		ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
	} else if (tokenHash && type) {
		ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
	}

	if (ok) {
		// convites pendentes para este e-mail viram acesso ao grupo
		await supabase.rpc("aceitar_convites");
		return NextResponse.redirect(destino);
	}
	return NextResponse.redirect(new URL("/entrar?erro=link", request.nextUrl.origin));
}
