import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
	title: "Rateio Solar — Rateio de energia solar",
	description:
		"Calcule o rateio justo de energia solar entre múltiplas unidades consumidoras",
};

export default function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		<html lang="pt-BR">
			<body className="antialiased" suppressHydrationWarning>{children}</body>
		</html>
	);
}
