import Link from "next/link";
import { exigirLogin } from "@/lib/supabase/server";
import { sair } from "@/app/entrar/actions";

export default async function GruposLayout({ children }: { children: React.ReactNode }) {
	const { email } = await exigirLogin();
	return (
		<div className="min-h-screen bg-gray-50">
			<header className="border-b border-gray-200 bg-white">
				<div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
					<Link href="/grupos" className="flex items-center gap-2 font-bold text-emerald-700">
						{/* eslint-disable-next-line @next/next/no-img-element */}
						<img src="/logo.svg" alt="" className="h-8 w-8 rounded-lg" />
						Rateio Solar
					</Link>
					<div className="flex items-center gap-4 text-sm text-gray-600">
						<Link href="/" className="hover:text-gray-900">
							Calculadora
						</Link>
						{email && <span className="hidden sm:inline">{email}</span>}
						<form action={sair}>
							<button type="submit" className="rounded-lg px-3 py-1 ring-1 ring-gray-300 hover:bg-gray-50">
								Sair
							</button>
						</form>
					</div>
				</div>
			</header>
			<main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
		</div>
	);
}
