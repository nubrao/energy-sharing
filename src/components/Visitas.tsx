"use client";

import { Analytics } from "@vercel/analytics/next";
import { urlAnonima } from "@/lib/urlAnonima";

/** Contagem de visitas (Vercel Web Analytics), sem cookies e sem IDs de grupo na URL. */
export function Visitas() {
	return <Analytics beforeSend={(evento) => ({ ...evento, url: urlAnonima(evento.url) })} />;
}
