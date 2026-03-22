declare module "pdf-parse/lib/pdf-parse" {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	function pdfParse(dataBuffer: Buffer, options?: any): Promise<{ text: string; numpages: number; info: any; metadata: any; version: string }>;
	export default pdfParse;
}
