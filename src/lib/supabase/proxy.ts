import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Áreas que exigem login. A calculadora da página inicial continua aberta. */
const PROTEGIDAS = ["/grupos"];

/** Renova a sessão a cada requisição e manda para /entrar quem não está logado. */
export async function updateSession(request: NextRequest) {
	let resposta = NextResponse.next({ request });

	const supabase = createServerClient(
		process.env.NEXT_PUBLIC_SUPABASE_URL!,
		process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
		{
			cookies: {
				getAll() {
					return request.cookies.getAll();
				},
				setAll(cookiesToSet, headers) {
					cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
					resposta = NextResponse.next({ request });
					cookiesToSet.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
					Object.entries(headers ?? {}).forEach(([k, v]) => resposta.headers.set(k, v));
				},
			},
		},
	);

	// Nada entre createServerClient e getClaims (evita sessões caindo sem motivo).
	const { data } = await supabase.auth.getClaims();
	const logado = Boolean(data?.claims?.sub);

	const caminho = request.nextUrl.pathname;
	if (!logado && PROTEGIDAS.some((p) => caminho === p || caminho.startsWith(`${p}/`))) {
		const url = request.nextUrl.clone();
		url.pathname = "/entrar";
		url.search = "";
		url.searchParams.set("voltar", caminho);
		const redir = NextResponse.redirect(url);
		resposta.cookies.getAll().forEach((c) => redir.cookies.set(c));
		return redir;
	}
	return resposta;
}
