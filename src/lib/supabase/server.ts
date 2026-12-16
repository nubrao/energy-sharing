import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Database } from "@/lib/database.types";

/**
 * Cliente do Supabase para o servidor (Server Components, Server Actions, rotas).
 * Usa a sessão de quem está logado: as regras de acesso (RLS) do banco valem sempre.
 * Crie um por requisição; não guarde em variável global.
 */
export async function createClient() {
	const cookieStore = await cookies();
	return createServerClient<Database>(
		process.env.NEXT_PUBLIC_SUPABASE_URL!,
		process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
		{
			cookies: {
				getAll() {
					return cookieStore.getAll();
				},
				setAll(cookiesToSet) {
					try {
						cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
					} catch {
						// Chamado de um Server Component: o proxy já renova a sessão.
					}
				},
			},
		},
	);
}

/** Cliente + id e e-mail de quem está logado (validados pelo getClaims). Sem login → /entrar. */
export async function exigirLogin() {
	const supabase = await createClient();
	const { data } = await supabase.auth.getClaims();
	const claims = data?.claims;
	if (!claims?.sub) redirect("/entrar");
	return { supabase, userId: claims.sub as string, email: (claims.email as string | undefined) ?? null };
}
