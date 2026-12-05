import { ReactiveStore } from "@luna/core";
import { redux, TidalApi } from "@luna/lib";

import type { Album, Artist, Id, ReleaseType } from "./logic";

type Page<T> = { totalNumberOfItems: number; items: T[] };
type Favorite<T> = { created: string; item: T };
type Saved = { id: Id; saved?: string };
export type Progress = (done: number, total: number) => void;

const PAGE_SIZE = 50;
const CONCURRENCY = 4;
const DISCOGRAPHY_AGE = 7 * 24 * 60 * 60 * 1000;
const DISCOGRAPHY_LIMIT = 300;
/** Shared by both plugins, so the collection is only read once. */
const store = ReactiveStore.getStore("random-library");

const TYPES: Record<string, ReleaseType> = { ALBUM: "album", EP: "ep", SINGLE: "single" };

const toAlbum = (item: redux.Album, saved?: string): Album => {
	const credited = (item.artists?.length ? item.artists : [item.artist]).filter(Boolean);
	const artistNames = credited.map(({ name }) => name);
	const version = item.version?.trim();
	return {
		id: item.id,
		title: version && !item.title.toLowerCase().includes(version.toLowerCase()) ? `${item.title} (${version})` : item.title,
		artist: artistNames.join(", "),
		artistNames,
		artistId: (item.artist ?? credited[0])?.id,
		cover: item.cover ?? "",
		type: TYPES[item.type as string] ?? "album",
		tracks: item.numberOfTracks ?? 0,
		released: item.releaseDate ?? item.streamStartDate?.slice(0, 10) ?? "",
		explicit: item.explicit ?? false,
		saved,
	};
};

const toArtist = (item: redux.Artist, saved?: string): Artist => ({ id: item.id, name: item.name, picture: item.picture, saved });

const get = async <T>(path: string, query: string): Promise<T> => {
	const response = await fetch(`https://desktop.tidal.com/v1/${path}?${query}&${TidalApi.queryArgs()}`, { headers: await TidalApi.getAuthHeaders() });
	if (!response.ok) throw new Error(`TIDAL returned ${response.status}`);
	return response.json();
};

/** Runs `load` for each offset after the first page, a few at a time, in order. */
const remaining = async <T>(total: number, load: (offset: number) => Promise<T[]>, onPage: (count: number) => void): Promise<T[]> => {
	const offsets: number[] = [];
	for (let offset = PAGE_SIZE; offset < total; offset += PAGE_SIZE) offsets.push(offset);
	const pages = new Map<number, T[]>();
	const worker = async () => {
		for (let offset = offsets.shift(); offset !== undefined; offset = offsets.shift()) {
			const items = await load(offset);
			pages.set(offset, items);
			onPage(items.length);
		}
	};
	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	return [...pages].sort(([a], [b]) => a - b).flatMap(([, items]) => items);
};

/** TIDAL lists the newest saves first, so reading stops at known items unless the total shows that something was removed. */
const refreshFavorites = async <R, T extends Saved>(
	kind: "albums" | "artists",
	known: readonly T[],
	map: (item: R, saved: string) => T,
	onProgress: Progress,
): Promise<T[]> => {
	const { userId } = redux.store.getState().session;
	const load = async (offset: number) => {
		const page = await get<Page<Favorite<R>>>(`users/${userId}/favorites/${kind}`, `limit=${PAGE_SIZE}&offset=${offset}&order=DATE&orderDirection=DESC`);
		return { total: page.totalNumberOfItems, items: page.items.map(({ created, item }) => map(item, created)) };
	};
	const save = async (items: T[]) => {
		const unique = [...new Map(items.map((item) => [item.id, item])).values()];
		await store.set(kind, unique);
		return unique;
	};

	const { total, items: fresh } = await load(0);
	const merged = new Map([...known, ...fresh].map((item) => [item.id, item]));
	const knownIds = new Set(known.map(({ id }) => id));
	if (merged.size === total && fresh.some(({ id }) => knownIds.has(id))) {
		const freshIds = new Set(fresh.map(({ id }) => id));
		const changed = fresh.some(({ id }) => !knownIds.has(id));
		return changed ? save([...fresh, ...known.filter(({ id }) => !freshIds.has(id))]) : (known as T[]);
	}
	let done = fresh.length;
	onProgress(done, total);
	const rest = await remaining(
		total,
		async (offset) => (await load(offset)).items,
		(count) => onProgress((done += count), total),
	);
	return save([...fresh, ...rest]);
};

export type ReleaseCatalogMeta = { at: number; count: number };
export type ReleaseCatalog = { at: number; total: number; releases: Album[] };

export const loadReleaseCatalogMeta = async (): Promise<ReleaseCatalogMeta | undefined> =>
	ReactiveStore.getStore("release-list").get<ReleaseCatalogMeta>("catalogMeta");

/** Release List's catalog, without the albums that aren't out yet; empty until Release List has synced. */
export const loadReleaseCatalog = async (): Promise<ReleaseCatalog> => {
	const catalog = await ReactiveStore.getStore("release-list").get<{ at?: number; releases: (Album & { waiting?: boolean })[] }>("catalog");
	const releases = catalog?.releases ?? [];
	return { at: catalog?.at ?? 0, total: releases.length, releases: releases.filter((release) => !release.waiting) };
};

export const cached = async <T>(key: string, fallback: T): Promise<T> => (await store.get<T>(key)) ?? fallback;
export const remember = <T>(key: string, value: T) => store.set(key, value);

export const refreshAlbums = (known: readonly Album[], onProgress: Progress) =>
	refreshFavorites<redux.Album, Album>("albums", known, toAlbum, onProgress);
export const refreshArtists = (known: readonly Artist[], onProgress: Progress) =>
	refreshFavorites<redux.Artist, Artist>("artists", known, toArtist, onProgress);

type Discography = { at: number; albums: Album[] };
const discographyKey = (id: Id) => `artist:${id}`;

const fetchDiscography = async (id: Id): Promise<Album[]> => {
	const list = async (filter: string) => {
		const load = async (offset: number) => get<Page<redux.Album>>(`artists/${id}/albums`, `limit=${PAGE_SIZE}&offset=${offset}${filter}`);
		const first = await load(0);
		const rest = await remaining(
			first.totalNumberOfItems,
			async (offset) => (await load(offset)).items,
			() => {},
		);
		return [...first.items, ...rest].map((item) => toAlbum(item));
	};
	const lists = await Promise.all([list(""), list("&filter=EPSANDSINGLES")]);
	return [...new Map(lists.flat().map((album) => [album.id, album])).values()];
};

const pruneDiscographies = async () => {
	const keys = (await store.keys()).filter((key) => key.startsWith("artist:"));
	if (keys.length <= DISCOGRAPHY_LIMIT) return;
	const aged = await Promise.all(keys.map(async (key) => ({ key, at: (await store.get<Discography>(key))?.at ?? 0 })));
	aged.sort((a, b) => a.at - b.at);
	await Promise.all(aged.slice(0, keys.length - DISCOGRAPHY_LIMIT).map(({ key }) => store.del(key)));
};

export const loadDiscography = async (id: Id, force = false): Promise<Album[]> => {
	const known = await store.get<Discography>(discographyKey(id));
	if (known && !force && Date.now() - known.at < DISCOGRAPHY_AGE) return known.albums;
	const albums = await fetchDiscography(id);
	await store.set<Discography>(discographyKey(id), { at: Date.now(), albums });
	await pruneDiscographies();
	return albums;
};

/** For an artist in the history that is no longer followed. */
export const fetchArtist = async (id: Id): Promise<Artist | undefined> => {
	const artist = await TidalApi.artist(id);
	return artist && toArtist(artist);
};

export const clearCache = async () => {
	await Promise.all((await store.keys()).map((key) => store.del(key)));
};

export const playAlbum = async (id: Id) => {
	const items = await TidalApi.albumItems(id);
	const mediaItemIds = (items ?? []).map(({ item }) => item.id);
	if (mediaItemIds.length === 0) throw new Error("TIDAL returned no tracks for this album");
	redux.actions["playQueue/ADD_NOW"]({ context: { type: "album", id }, mediaItemIds, fromIndex: 0, overwritePlayQueue: true });
};

export const playArtist = async (id: Id) => {
	const { items } = await get<Page<{ id: Id }>>(`artists/${id}/toptracks`, "limit=50&offset=0");
	if (items.length === 0) throw new Error("TIDAL has no top tracks for this artist");
	redux.actions["playQueue/ADD_NOW"]({ context: { type: "artist", id }, mediaItemIds: items.map((track) => track.id), fromIndex: 0, overwritePlayQueue: true });
};

/** Lets the plugin ask an open page to refresh after something was saved or removed. */
export const libraryChanged = new EventTarget();

/** Dispatched with the saved album, so an open page can show it at once. */
export const albumSaved = new EventTarget();

/** TIDAL's own heart action, so the rest of TIDAL shows the change too. */
export const saveAlbum = (album: Album) => {
	redux.actions["content/TOGGLE_FAVORITE_ITEMS"]({ from: "heart", forceFavorite: true, items: [{ itemId: Number(album.id), itemType: "album" }] });
	const { id, title, artist, artistNames, artistId, cover, type, tracks, released, explicit } = album;
	const detail: Album = { id, title, artist, artistNames, artistId, cover, type, tracks, released, explicit, saved: new Date().toISOString() };
	albumSaved.dispatchEvent(new CustomEvent<Album>("saved", { detail }));
};

type Position = [number, number];

/** TIDAL's own right-click menus, which read the album or artist from its store. */
export const openAlbumMenu = async (id: Id, position: Position) => {
	if (redux.store.getState().content.albums[String(id) as never] === undefined) {
		const album = await TidalApi.album(id);
		if (album === undefined) throw new Error("TIDAL doesn't have this album anymore");
		redux.actions["content/ADD_ALBUMS"]({ albums: [album] });
	}
	redux.actions["contextMenu/OPEN"]({ type: "ALBUM", id: Number(id), position });
};

export const openArtistMenu = async (id: Id, position: Position) => {
	if (redux.store.getState().content.artists[String(id) as never] === undefined) {
		const artist = await TidalApi.artist(id);
		if (artist === undefined) throw new Error("TIDAL doesn't have this artist anymore");
		redux.actions["content/LOAD_ARTIST_SUCCESS"]({ artist, id: Number(id) });
	}
	redux.actions["contextMenu/OPEN"]({ type: "ARTIST", id: Number(id), position });
};

export const openAlbum = (id: Id) => redux.actions["router/PUSH"]({ pathname: `/album/${id}`, search: "", replace: false });
/** Cards only keep the first artist's id, so the others are looked up by name on the album. */
export const artistIdOf = async (album: Album, name: string): Promise<Id> => {
	if (album.artistId !== undefined && name === album.artistNames[0]) return album.artistId;
	const full = await TidalApi.album(album.id);
	const id = full?.artists?.find((artist) => artist.name === name)?.id ?? album.artistId;
	if (id === undefined) throw new Error("TIDAL doesn't have this artist anymore");
	return id;
};

export const openArtist = (id: Id) => redux.actions["router/PUSH"]({ pathname: `/artist/${id}`, search: "", replace: false });
