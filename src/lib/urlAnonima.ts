const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;

/** URL sem o que identifica alguém: tira parâmetros e âncora e troca IDs por [id]. */
export function urlAnonima(url: string): string {
	return url.replace(/[?#].*$/, "").replace(UUID, "[id]");
}
