import { Messager, ReactiveStore } from "@luna/core";
import { redux } from "@luna/lib";

import { request } from "./request.native";

type Request = {
	url: string;
	headers?: Record<string, string>;
	timeout?: number;
	onload: (response: { status: number; responseText: string }) => void;
	onerror: (reason?: string) => void;
	ontimeout: () => void;
};

const store = ReactiveStore.getStore("library-badges");
const values = new Map<string, unknown>();

/** Commands the script registers, shown as buttons in the plugin's settings. */
export const commands: { name: string; run: () => void }[] = [];

/** What library-badges.user.js uses in place of a userscript manager. */
export const host = {
	request({ url, headers = {}, timeout = 20000, onload, onerror, ontimeout }: Request) {
		request(url, headers, timeout).then(
			({ status, text }) => onload({ status, responseText: text }),
			(error) => (/timeout/i.test(String(error?.name ?? error)) || /timeout/i.test(String(error?.message)) ? ontimeout() : onerror(String(error?.message ?? error))),
		);
	},
	get: (key: string, fallback: unknown) => (values.has(key) ? values.get(key) : fallback),
	set(key: string, value: unknown) {
		values.set(key, value);
		return store.set(key, value);
	},
	menu: (name: string, run: () => void) => void commands.push({ name, run }),
	async ready() {
		for (const key of await store.keys()) values.set(key, await store.get(key));
	},
	notify: (message: string) => Messager.Info(message),
	copy: (text: string) => navigator.clipboard.writeText(text),
	paste: () => navigator.clipboard.readText(),
	albumInfo(id: string) {
		const album = redux.store.getState().content.albums[id as keyof redux.Content["albums"]] as redux.Album | undefined;
		if (album === undefined) return undefined;
		const version = album.version?.trim();
		return {
			title: version && !album.title.toLowerCase().includes(version.toLowerCase()) ? `${album.title} (${version})` : album.title,
			artists: (album.artists?.length ? album.artists : [album.artist]).map((artist) => artist?.name).filter(Boolean),
		};
	},
};
