import { normalizeTitle, type Id } from "./logic";

/** One artist on the hidden list; the shape is shared with Streaming Library's `/api/hidden` and the Spotify apps. */
export type HiddenArtist = { uri: string; name: string; releases: string[]; hiddenAt: number };
export type HiddenChanges = { add: HiddenArtist[]; remove: string[] };

export const MAX_HIDDEN_RELEASES = 200;
export const NO_CHANGES: HiddenChanges = { add: [], remove: [] };

export const tidalArtistUri = (id: Id) => `tidal:artist:${id}`;

/** A release as the hidden list records it, the same on every service: title without edition words and track count. */
export const hiddenReleaseKey = (title: string, tracks: number): string => `${normalizeTitle(title) || title.toLowerCase().trim()}|${Number(tracks) || 0}`;

/** An artist's key: its TIDAL URI, or its name when a release has no artist id. */
export const hiddenArtistKey = ({ artistId, artist }: { artistId?: Id; artist: string }): string =>
	artistId === undefined ? `name:${normalizeTitle(artist)}` : tidalArtistUri(artistId);

export const applyHiddenChanges = (list: readonly HiddenArtist[], { add, remove }: HiddenChanges): HiddenArtist[] => {
	const drop = new Set([...remove, ...add.map(({ uri }) => uri)]);
	return [...list.filter(({ uri }) => !drop.has(uri)), ...add];
};

/** Adds a change to the ones waiting to be sent; the newest change to an artist wins. */
export const mergeHiddenChanges = (pending: HiddenChanges, change: HiddenChanges): HiddenChanges => {
	const touched = new Set([...change.add.map(({ uri }) => uri), ...change.remove]);
	return {
		add: [...pending.add.filter(({ uri }) => !touched.has(uri)), ...change.add],
		remove: [...pending.remove.filter((uri) => !touched.has(uri)), ...change.remove],
	};
};

type Described = { artistId?: Id; artist: string; title: string; tracks: number; editions?: readonly { title: string; tracks: number }[] };

/** The hidden list entry for an artist, with the releases another service matches them by. */
export const hiddenEntry = (artistId: Id, name: string, releases: readonly Described[], now = Date.now()): HiddenArtist => {
	const keys = new Set<string>();
	for (const release of releases) {
		if (release.artistId !== artistId) continue;
		for (const each of [release, ...(release.editions ?? [])]) keys.add(hiddenReleaseKey(each.title, each.tracks));
	}
	return { uri: tidalArtistUri(artistId), name, releases: [...keys].slice(0, MAX_HIDDEN_RELEASES), hiddenAt: now };
};

/** Keys of the hidden artists among `releases`: TIDAL artists by URI, another service's by the same name and at least one shared release. */
export const hiddenArtistKeys = (hidden: readonly HiddenArtist[], releases: readonly Described[]): Set<string> => {
	const keys = new Set<string>();
	const foreign = new Map<string, Set<string>[]>();
	for (const artist of hidden) {
		if (artist.uri.startsWith("tidal:artist:")) keys.add(artist.uri);
		else if (artist.releases.length > 0) {
			const name = normalizeTitle(artist.name);
			if (!name) continue;
			const sets = foreign.get(name) ?? [];
			sets.push(new Set(artist.releases));
			foreign.set(name, sets);
		}
	}
	if (foreign.size === 0) return keys;
	for (const release of releases) {
		const key = hiddenArtistKey(release);
		if (keys.has(key)) continue;
		const candidates = foreign.get(normalizeTitle(release.artist));
		if (!candidates) continue;
		const titles = [release, ...(release.editions ?? [])].map((each) => hiddenReleaseKey(each.title, each.tracks));
		if (candidates.some((set) => titles.some((title) => set.has(title)))) keys.add(key);
	}
	return keys;
};

/** Keeps only well-formed entries from what a server or store hands back. */
export const cleanHiddenList = (value: unknown): HiddenArtist[] =>
	Array.isArray(value)
		? value
				.filter((entry): entry is HiddenArtist => typeof entry?.uri === "string")
				.map((entry) => ({ uri: entry.uri, name: String(entry.name ?? ""), releases: Array.isArray(entry.releases) ? entry.releases.filter((key: unknown) => typeof key === "string") : [], hiddenAt: Number(entry.hiddenAt) || 0 }))
		: [];
