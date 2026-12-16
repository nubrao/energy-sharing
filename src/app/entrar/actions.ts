"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/caminho";

export type EstadoEntrar = { ok: boolean; mensagem: string } | null;

const emailSchema = z.string().trim().toLowerCase().email("Digite um e-mail válido");

/** Manda o link de acesso por e-mail (cria a conta no primeiro acesso). */
export async function enviarLink(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
	const email = emailSchema.safeParse(form.get("email"));
	if (!email.success) return { ok: false, mensagem: email.error.issues[0].message };

	const h = await headers();
	const origem = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
	const voltar = caminhoSeguro(form.get("voltar")?.toString());

	const supabase = await createClient();
	const { error } = await supabase.auth.signInWithOtp({
		email: email.data,
		options: {
			shouldCreateUser: true,
			emailRedirectTo: `${origem}/auth/confirm?voltar=${encodeURIComponent(voltar)}`,
		},
	});
	if (error) {
		const msg = /rate limit/i.test(error.message)
			? "Muitos e-mails enviados em pouco tempo. Espere alguns minutos e tente de novo."
			: "Não foi possível enviar o link agora. Tente de novo em instantes.";
		return { ok: false, mensagem: msg };
	}
	return { ok: true, mensagem: `Enviamos um link de acesso para ${email.data}. Abra o e-mail neste mesmo navegador.` };
}

export async function sair() {
	const supabase = await createClient();
	await supabase.auth.signOut();
	redirect("/entrar");
}
