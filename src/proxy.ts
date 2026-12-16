import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
	return updateSession(request);
}

export const config = {
	// Só onde há sessão envolvida: telas logadas, login e retorno do link do e-mail.
	matcher: ["/grupos/:path*", "/entrar", "/auth/:path*"],
};
