/** Pushes run in Node, so the server needs no CORS setting for TIDAL and plain http addresses on the LAN work. */
export const putSnapshot = async (url: string, body: string): Promise<{ status: number; text: string }> => {
	if (!/^https?:$/.test(new URL(url).protocol)) throw new Error("Only http and https addresses are supported");
	const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body, signal: AbortSignal.timeout(60_000) });
	return { status: response.status, text: await response.text() };
};
