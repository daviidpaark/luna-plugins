import React from "react";

import { Messager, ReactiveStore } from "@luna/core";
import { LunaButtonSetting, LunaSetting, LunaTextSetting } from "@luna/ui";

import { imageUrl } from "./cards";
import { cached } from "./library";
import { applyHiddenChanges, cleanHiddenList, mergeHiddenChanges, NO_CHANGES, type HiddenArtist, type HiddenChanges } from "./hidden";
import { dropDuplicates, type Album, type Artist } from "./logic";
import { getText, putSnapshot } from "./server.native";
import { unloads } from "./unloads";

/** Both plugins push to the same Streaming Library container, so they share its address. */
const settings = await ReactiveStore.getPluginStorage<{ url: string }>("streaming-library", { url: "" });
const lastBody: Record<string, string> = {};
unloads.add(() => {
	delete lastBody.library;
	delete lastBody.releases;
});

const serverUrl = () => settings.url.trim().replace(/\/+$/, "");

const hashText = (text: string): string => {
	let h1 = 0x811c9dc5;
	let h2 = 0x9e3779b9;
	for (let i = 0; i < text.length; i++) {
		const code = text.charCodeAt(i);
		h1 = Math.imul(h1 ^ code, 0x01000193);
		h2 = Math.imul(h2 ^ code, 0x85ebca6b);
	}
	return `${(h1 >>> 0).toString(36)}:${(h2 >>> 0).toString(36)}`;
};

const albumUri = (album: Album) => `tidal:album:${album.id}`;
const artistUri = (id: Album["artistId"]) => (id === undefined ? "" : `tidal:artist:${id}`);

/** The snapshot shape is shared with SYNCS in Streaming Library's server.js. */
const toEntry = (album: Album) => ({
	uri: albumUri(album),
	name: album.title,
	artist: album.artist,
	artistNames: album.artistNames,
	artistUri: artistUri(album.artistId),
	imageUrl: album.cover ? imageUrl(album.cover, 640) : "",
	type: album.type,
	releaseDate: album.released,
	trackCount: album.tracks,
	...(album.explicit ? { explicit: true } : {}),
});

const ensureBase = (notify: boolean): string => {
	const base = serverUrl();
	if (!base && notify) Messager.Warn("Set the Streaming Library sync address first");
	return base;
};

/** Sends a snapshot when an address is set and it changed since the last push; `notify` reports the outcome. */
const push = async (base: string, path: "library" | "releases", buildBody: () => string, count: string, notify: boolean, dedupeKey?: string) => {
	const body = dedupeKey === undefined ? buildBody() : undefined;
	const hash = hashText(dedupeKey ?? body!);
	if (!notify && lastBody[path] === hash) return;
	const payload = body ?? buildBody();
	try {
		const { status, text } = await putSnapshot(`${base}/api/${path}`, payload);
		if (status !== 200) throw new Error(status === 405 ? "This is the read-only address. Use the sync port." : `HTTP ${status} ${text}`.trim());
		lastBody[path] = hash;
		if (notify) Messager.Info(`Sent ${count} to Streaming Library`);
	} catch (error) {
		console.warn("[Streaming Library] push failed:", error);
		if (notify) Messager.Error(`Streaming Library sync failed: ${error instanceof Error ? error.message : error}`);
	}
};

export const pushLibrary = (albums: readonly Album[], artists: readonly Artist[], notify = false) => {
	const base = ensureBase(notify);
	if (!base) return Promise.resolve();
	if (!albums.length && !artists.length) {
		if (notify) Messager.Warn("Nothing loaded to sync yet. Open Random Library first.");
		return Promise.resolve();
	}
	return push(
		base,
		"library",
		() =>
			JSON.stringify({
				provider: "tidal",
				albums: albums.map(toEntry),
				artists: artists.map((artist) => ({ uri: artistUri(artist.id), name: artist.name, imageUrl: artist.picture ? imageUrl(artist.picture, 320) : "" })),
			}),
		`${albums.length.toLocaleString()} albums and ${artists.length.toLocaleString()} artists`,
		notify,
	);
};

/** Albums that aren't out yet go to Coming Soon. */
export const pushReleases = async (releases: readonly (Album & { waiting?: boolean })[], notify = false) => {
	const base = ensureBase(notify);
	if (!base) return;
	if (!releases.length) {
		if (notify) Messager.Warn("No releases loaded to sync yet. Open Release List first.");
		return;
	}
	const savedIds = new Set((await cached<Album[]>("albums", [])).map(({ id }) => id));
	const unique = dropDuplicates(releases, savedIds) as (Album & { waiting?: boolean })[];
	const items = unique.filter((release) => !release.waiting).map(toEntry);
	const preReleases = unique.filter((release) => release.waiting).map(toEntry);
	return push(
		base,
		"releases",
		() => JSON.stringify({ provider: "tidal", items, sync: { preReleases, preReleaseCheckedAt: Date.now() } }),
		`${unique.length.toLocaleString()} releases`,
		notify,
		JSON.stringify({ items, preReleases }),
	);
};

export const ServerSettings = ({ onSync }: { onSync: () => Promise<unknown> }) => {
	const [url, setUrl] = React.useState(settings.url);
	return (
		<>
			<LunaTextSetting
				title="Streaming Library sync address"
				desc="The sync port of a Streaming Library container with PROVIDER=tidal, for example http://192.168.1.100:8091. Shared by Random Library and Release List."
				value={url}
				onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
					setUrl(event.target.value);
					settings.url = event.target.value;
				}}
			/>
			<LunaButtonSetting title="Sync now" desc="Send what this plugin has loaded to Streaming Library" onClick={() => onSync().catch(Messager.Error)}>
				Sync
			</LunaButtonSetting>
		</>
	);
};

/**
 * Artists hidden from Discover and Release List, shared by both plugins and, through Streaming Library, with Spotify.
 * Changes made while it can't be reached wait in `pending` and go out with the next sync.
 */
const hiddenStore = await ReactiveStore.getPluginStorage<{ artists: HiddenArtist[]; pending: HiddenChanges }>("hidden-artists", { artists: [], pending: NO_CHANGES });
const hiddenChanged = new EventTarget();
const setHidden = (artists: HiddenArtist[]) => {
	hiddenStore.artists = artists;
	hiddenChanged.dispatchEvent(new Event("change"));
};

/** Sends waiting changes, then takes the combined list from Streaming Library. */
export const syncHidden = async (): Promise<void> => {
	const base = serverUrl();
	if (!base) return;
	const pending = hiddenStore.pending;
	const sentText = JSON.stringify(pending);
	try {
		let artists: unknown;
		if (pending.add.length || pending.remove.length) {
			const sent = await putSnapshot(`${base}/api/hidden`, sentText).catch(() => undefined);
			if (sent?.status === 200) {
				artists = JSON.parse(sent.text).artists;
				// Keep anything changed while the request was out
				if (JSON.stringify(hiddenStore.pending) === sentText) hiddenStore.pending = NO_CHANGES;
			}
		}
		if (artists === undefined) {
			const { status, text } = await getText(`${base}/api/sync/hidden`);
			if (status !== 200) throw new Error(`HTTP ${status}`);
			artists = JSON.parse(text).artists;
		}
		setHidden(applyHiddenChanges(cleanHiddenList(artists), hiddenStore.pending));
	} catch (error) {
		console.warn("[Streaming Library] hidden artists sync failed:", error);
	}
};

export const changeHidden = (change: HiddenChanges) => {
	hiddenStore.pending = mergeHiddenChanges(hiddenStore.pending, change);
	setHidden(applyHiddenChanges(hiddenStore.artists, change));
	void syncHidden();
};

/** The hidden list, pulled from Streaming Library whenever `active` turns on. */
export const useHiddenArtists = (active = true): HiddenArtist[] => {
	const [artists, setArtists] = React.useState(() => cleanHiddenList(hiddenStore.artists));
	React.useEffect(() => {
		const onChange = () => setArtists(cleanHiddenList(hiddenStore.artists));
		hiddenChanged.addEventListener("change", onChange);
		return () => hiddenChanged.removeEventListener("change", onChange);
	}, []);
	React.useEffect(() => {
		if (active) void syncHidden();
	}, [active]);
	return artists;
};

/** Settings > Hidden in both plugins: every hidden artist, with a button to show them again. */
export const HiddenSettings = () => {
	const artists = useHiddenArtists();
	const sorted = [...artists].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
	return (
		<>
			<LunaSetting
				title={`Hidden (${artists.length})`}
				desc={
					artists.length
						? "Artists left out of Discover and Release List; the Hidden button on either shows them for a while. Shared with Spotify through Streaming Library."
						: "No hidden artists. Hide one with the eye button on a cover in Random Library's Discover."
				}
			/>
			{sorted.map((artist) => (
				<LunaButtonSetting
					key={artist.uri}
					title={artist.name || artist.uri}
					desc={artist.uri.startsWith("tidal:artist:") ? "Hidden in TIDAL" : "Hidden in Spotify"}
					onClick={() => changeHidden({ add: [], remove: [artist.uri] })}
				>
					+ Restore
				</LunaButtonSetting>
			))}
		</>
	);
};
