/** Requests run in Node, so servers don't have to allow TIDAL's origin and plain http addresses work. */
export const request = async (url: string, headers: Record<string, string>, timeout: number): Promise<{ status: number; text: string }> => {
	if (!/^https?:$/.test(new URL(url).protocol)) throw new Error("Only http and https addresses are supported");
	const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeout) });
	return { status: response.status, text: await response.text() };
};
