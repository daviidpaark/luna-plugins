export type ReleaseType = "album" | "ep" | "single";
export type Id = string | number;

export type Album = {
	id: Id;
	title: string;
	artist: string;
	artistNames: string[];
	artistId?: Id;
	cover: string;
	type: ReleaseType;
	tracks: number;
	released: string;
	explicit: boolean;
	saved?: string;
};

export type Artist = { id: Id; name: string; picture?: string | null; saved?: string };

export type Edition = { id: Id; title: string; tracks: number; released: string; isSaved: boolean };
export type Release = Album & { editions: Edition[]; isSaved: boolean; hasUpgrade: boolean };

export const RELEASE_TYPES: ReleaseType[] = ["album", "ep", "single"];
export const RELEASE_FILTERS = ["all", "saved", "album", "ep", "single", "editions"] as const;
export type ReleaseFilter = (typeof RELEASE_FILTERS)[number];
export const SORTS = ["shuffle", "name-asc", "name-desc", "artist-asc", "artist-desc", "date-desc", "date-asc"] as const;
export type Sort = (typeof SORTS)[number];

export const shuffle = <T>(items: readonly T[]): T[] => {
	const shuffled = [...items];
	for (let i = shuffled.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
	}
	return shuffled;
};

/** Keeps a saved order: known ids stay in place, new items are shuffled in front. */
export const applyOrder = <T extends { id: Id }>(items: readonly T[], order: readonly Id[]): T[] => {
	const byId = new Map(items.map((item) => [item.id, item]));
	const kept: T[] = [];
	for (const id of order) {
		const item = byId.get(id);
		if (item === undefined) continue;
		kept.push(item);
		byId.delete(id);
	}
	return [...shuffle([...byId.values()]), ...kept];
};

const stripMarks = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");

const EDITION_WORDS =
	"deluxe|expanded|anniversary|remaster|special|bonus|clean|explicit|edition|re-?issue|reissue|mono|stereo|version|cut|box set|collector";

/** Title without edition words; mirrors random-library for Spotify. */
export const normalizeTitle = (title: string): string =>
	stripMarks(title)
		.toLowerCase()
		.replace(/['"’“”`]/g, "")
		.replace(new RegExp(`\\s*[([{][^)\\]}]*(${EDITION_WORDS}|live)[^)\\]}]*[)\\]}]`, "gi"), "")
		.replace(new RegExp(`\\s*-\\s*.*(${EDITION_WORDS}).*`, "gi"), "")
		.replace(/\s*[([{]\d{4}[)\]}]/g, "")
		.replace(/[^\p{L}\p{N}\s]/gu, "")
		.replace(/\s+/g, " ")
		.trim();

const exactKey = (title: string) => title.toLowerCase().trim();
const nameKey = (artist: string, album: Album) => `${normalizeTitle(artist)}:${exactKey(album.title)}:${album.tracks}`;

export const editionInfo = (title: string) => {
	const lower = title.toLowerCase();
	return {
		isDeluxe: /deluxe|director'?s cut|expanded|complete|special edition|bonus/.test(lower),
		isRemaster: /remaster|anniversary|re-?issue|mix/.test(lower),
	};
};

export const normalizeSearch = (text: string): string => stripMarks(text).toLowerCase().replace(/\$/g, "s").trim();

export const searchMatcher = (rawQuery: string): ((text: string) => boolean) => {
	const query = normalizeSearch(rawQuery);
	if (!query) return () => true;
	const compact = query.replace(/[^\p{L}\p{N}]/gu, "");
	return (text) => {
		const normalized = normalizeSearch(text);
		return normalized.includes(query) || (compact !== "" && normalized.replace(/[^\p{L}\p{N}]/gu, "").includes(compact));
	};
};

/** Looks up saved albums by id, or by the exact title and track count under any of their artists. */
export const savedIndex = (saved: readonly Album[]) => {
	const ids = new Set(saved.map(({ id }) => id));
	const names = new Set<string>();
	for (const album of saved) {
		for (const artist of new Set([album.artist, ...album.artistNames])) names.add(nameKey(artist, album));
	}
	return (album: Album): boolean =>
		ids.has(album.id) || album.artistNames.some((artist) => names.has(nameKey(artist, album)));
};

/** TIDAL lists the same release several times; identical copies count as one, preferring the copy in the collection. */
export const dropDuplicates = (albums: readonly Album[], savedIds: ReadonlySet<Id>): Album[] => {
	const copies = new Map<string, Album>();
	for (const album of albums) {
		const key = `${exactKey(album.title)}|${album.tracks}|${normalizeTitle(album.artist)}`;
		const other = copies.get(key);
		const better =
			other === undefined ||
			(savedIds.has(album.id) && !savedIds.has(other.id)) ||
			(!savedIds.has(other.id) && album.explicit && !other.explicit);
		if (better) copies.set(key, album);
	}
	return [...copies.values()];
};

/** One card per title, with singles kept apart from albums and EPs: the saved edition, otherwise deluxe, then remaster, then newest. */
export const groupEditions = (albums: readonly Album[], saved: readonly Album[]): Release[] => {
	const isSaved = savedIndex(saved);
	const groups = new Map<string, Album[]>();
	for (const album of dropDuplicates(albums, new Set(saved.map(({ id }) => id)))) {
		const key = `${album.type === "single"}|${normalizeTitle(album.title) || exactKey(album.title)}`;
		const group = groups.get(key);
		if (group) group.push(album);
		else groups.set(key, [album]);
	}

	const releases = [...groups.values()].map((group): Release => {
		const ranked = group
			.map((album) => ({ album, saved: isSaved(album), ...editionInfo(album.title) }))
			.sort(
				(a, b) =>
					Number(b.saved) - Number(a.saved) ||
					Number(b.isDeluxe) - Number(a.isDeluxe) ||
					Number(b.isRemaster) - Number(a.isRemaster) ||
					b.album.released.localeCompare(a.album.released),
			);
		const [first] = ranked;
		return {
			...first.album,
			type: group.some(({ type }) => type === "album") ? "album" : first.album.type,
			isSaved: first.saved,
			hasUpgrade: first.saved && !first.isDeluxe && !first.isRemaster && ranked.some((entry) => entry.isDeluxe || entry.isRemaster),
			editions: ranked.map(({ album, saved }) => ({ id: album.id, title: album.title, tracks: album.tracks, released: album.released, isSaved: saved })),
		};
	});
	return releases.sort((a, b) => b.released.localeCompare(a.released));
};

/** Releases by followed artists from Release List's catalog, each artist's editions of one title merged. */
export const discoverReleases = (catalog: readonly Album[], saved: readonly Album[]): Release[] => {
	const byArtist = new Map<Id, Album[]>();
	for (const album of catalog) {
		const key = album.artistId ?? album.artist;
		const list = byArtist.get(key);
		if (list) list.push(album);
		else byArtist.set(key, [album]);
	}
	return [...byArtist.values()].flatMap((albums) => groupEditions(albums, saved));
};

/** Shuffle that gives every artist equal weight: each artist's Nth release of a type lands in round N. */
export const shuffleByArtist = <T extends Album>(items: readonly T[]): T[] => {
	const rounds = new Map<string, number>();
	return shuffle(items)
		.map((item) => {
			const key = `${item.artistId ?? item.artist}|${item.type}`;
			const round = rounds.get(key) ?? 0;
			rounds.set(key, round + 1);
			return { item, round };
		})
		.sort((a, b) => a.round - b.round)
		.map(({ item }) => item);
};

export const countFilters = (releases: readonly Release[]): Record<ReleaseFilter, number> => {
	const counts = { all: releases.length, saved: 0, album: 0, ep: 0, single: 0, editions: 0 };
	for (const release of releases) {
		counts[release.type]++;
		if (release.isSaved) counts.saved++;
		if (release.editions.length > 1) counts.editions++;
	}
	return counts;
};

export const filterReleases = (releases: readonly Release[], filter: ReleaseFilter): Release[] =>
	releases.filter((release) => {
		if (filter === "all") return true;
		if (filter === "saved") return release.isSaved;
		if (filter === "editions") return release.editions.length > 1;
		return release.type === filter;
	});

const byText = new Intl.Collator(undefined, { sensitivity: "base", numeric: true }).compare;

/** Items arrive in shuffled order, so "shuffle" leaves them alone. */
export const sortAlbums = (albums: readonly Album[], sort: Sort): Album[] => {
	if (sort === "shuffle") return [...albums];
	const [field, direction] = sort.split("-");
	const sign = direction === "asc" ? 1 : -1;
	return [...albums].sort((a, b) => {
		if (field === "name") return sign * byText(a.title, b.title);
		if (field === "artist") return sign * byText(a.artist, b.artist) || b.released.localeCompare(a.released);
		return sign * a.released.localeCompare(b.released);
	});
};

export const sortArtists = (artists: readonly Artist[], sort: Sort): Artist[] => {
	if (!sort.startsWith("artist-")) return [...artists];
	const sign = sort === "artist-asc" ? 1 : -1;
	return [...artists].sort((a, b) => sign * byText(a.name, b.name));
};
