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

const stripMarks = (text: string) => text.normalize("NFD").replace(RE_MARKS, "");

const EDITION_WORDS =
	"deluxe|expanded|anniversary|remaster|special|bonus|clean|explicit|edition|re-?issue|reissue|mono|stereo|version|cut|box set|collector";

const RE_MARKS = /\p{M}/gu;
const RE_QUOTES = /['"’“”`]/g;
const RE_BRACKET_EDITION = new RegExp(`\\s*[([{][^)\\]}]*(${EDITION_WORDS}|live)[^)\\]}]*[)\\]}]`, "gi");
const RE_DASH_EDITION = new RegExp(`\\s*-\\s*.*(${EDITION_WORDS}).*`, "gi");
const RE_YEAR = /\s*[([{]\d{4}[)\]}]/g;
const RE_NON_WORD = /[^\p{L}\p{N}\s]/gu;
const RE_SPACE = /\s+/g;
const RE_DELUXE = /deluxe|director'?s cut|expanded|complete|special edition|bonus/;
const RE_REMASTER = /remaster|anniversary|re-?issue|mix/;

/** Title without edition words; mirrors random-library for Spotify. */
export const normalizeTitle = (title: string): string =>
	stripMarks(title)
		.toLowerCase()
		.replace(RE_QUOTES, "")
		.replace(RE_BRACKET_EDITION, "")
		.replace(RE_DASH_EDITION, "")
		.replace(RE_YEAR, "")
		.replace(RE_NON_WORD, "")
		.replace(RE_SPACE, " ")
		.trim();

const cachedNormalize = (): ((text: string) => string) => {
	const cache = new Map<string, string>();
	return (text) => {
		let value = cache.get(text);
		if (value === undefined) {
			value = normalizeTitle(text);
			cache.set(text, value);
		}
		return value;
	};
};

const exactKey = (title: string) => title.toLowerCase().trim();
const nameKey = (artist: string, album: Album, normalize = normalizeTitle) =>
	`${normalize(artist)}:${exactKey(album.title)}:${album.tracks}`;

export const editionInfo = (title: string) => {
	const lower = title.toLowerCase();
	return {
		isDeluxe: RE_DELUXE.test(lower),
		isRemaster: RE_REMASTER.test(lower),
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
export const savedIndex = (saved: readonly Album[], normalize = cachedNormalize()) => {
	const ids = new Set(saved.map(({ id }) => id));
	const names = new Set<string>();
	for (const album of saved) {
		for (const artist of new Set([album.artist, ...album.artistNames])) names.add(nameKey(artist, album, normalize));
	}
	return (album: Album): boolean =>
		ids.has(album.id) || album.artistNames.some((artist) => names.has(nameKey(artist, album, normalize)));
};

/** TIDAL lists the same release several times; identical copies count as one, preferring the copy in the collection. */
export const dropDuplicates = (albums: readonly Album[], savedIds: ReadonlySet<Id>, normalize = cachedNormalize()): Album[] => {
	const copies = new Map<string, Album>();
	for (const album of albums) {
		const key = `${exactKey(album.title)}|${album.tracks}|${normalize(album.artist)}`;
		const other = copies.get(key);
		const better =
			other === undefined ||
			(savedIds.has(album.id) && !savedIds.has(other.id)) ||
			(!savedIds.has(other.id) && album.explicit && !other.explicit);
		if (better) copies.set(key, album);
	}
	return [...copies.values()];
};

const groupArtistEditions = (
	albums: readonly Album[],
	savedIds: ReadonlySet<Id>,
	isSaved: (album: Album) => boolean,
	normalize: (text: string) => string,
): Release[] => {
	const groups = new Map<string, Album[]>();
	for (const album of dropDuplicates(albums, savedIds, normalize)) {
		const key = `${album.type === "single"}|${normalizeTitle(album.title) || exactKey(album.title)}`;
		const group = groups.get(key);
		if (group) group.push(album);
		else groups.set(key, [album]);
	}

	return [...groups.values()].map((group): Release => {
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
};

/** One card per title, with singles kept apart from albums and EPs: the saved edition, otherwise deluxe, then remaster, then newest. */
export const groupEditions = (albums: readonly Album[], saved: readonly Album[]): Release[] => {
	const normalize = cachedNormalize();
	const savedIds = new Set(saved.map(({ id }) => id));
	return groupArtistEditions(albums, savedIds, savedIndex(saved, normalize), normalize).sort((a, b) => b.released.localeCompare(a.released));
};

const EMPTY_IDS: ReadonlySet<Id> = new Set();
const NOT_SAVED = () => false;

/** Releases by followed artists from Release List's catalog, each artist's editions of one title merged without saved state. */
export const groupCatalog = (catalog: readonly Album[]): Release[] => {
	const byArtist = new Map<Id, Album[]>();
	for (const album of catalog) {
		const key = album.artistId ?? album.artist;
		const list = byArtist.get(key);
		if (list) list.push(album);
		else byArtist.set(key, [album]);
	}
	const normalize = cachedNormalize();
	const releases: Release[] = [];
	for (const albums of byArtist.values()) {
		for (const release of groupArtistEditions(albums, EMPTY_IDS, NOT_SAVED, normalize)) releases.push(release);
	}
	return releases;
};

/** Layers the user's saved library onto grouped releases, returning unchanged objects when nothing changed. */
export const flagSavedReleases = (releases: readonly Release[], saved: readonly Album[]): Release[] => {
	const normalize = cachedNormalize();
	const ids = new Set(saved.map(({ id }) => id));
	const names = new Set<string>();
	const savedArtists = new Set<string>();
	for (const album of saved) {
		for (const artist of new Set([album.artist, ...album.artistNames])) {
			savedArtists.add(normalize(artist));
			names.add(nameKey(artist, album, normalize));
		}
	}
	return releases.map((release) => {
		let hasSavedArtist = false;
		for (const artist of release.artistNames) {
			if (savedArtists.has(normalize(artist))) {
				hasSavedArtist = true;
				break;
			}
		}
		const editionSaved = (edition: Edition): boolean => {
			if (ids.has(edition.id)) return true;
			if (!hasSavedArtist) return false;
			const title = exactKey(edition.title);
			for (const artist of release.artistNames) {
				const norm = normalize(artist);
				if (savedArtists.has(norm) && names.has(`${norm}:${title}:${edition.tracks}`)) return true;
			}
			return false;
		};
		let changed = false;
		for (const edition of release.editions) {
			if (editionSaved(edition) !== edition.isSaved) {
				changed = true;
				break;
			}
		}
		if (!changed) return release;
		const savedEditions: Edition[] = [];
		const unsavedEditions: Edition[] = [];
		for (const edition of release.editions) {
			const isSaved = editionSaved(edition);
			const next = isSaved === edition.isSaved ? edition : { ...edition, isSaved };
			(isSaved ? savedEditions : unsavedEditions).push(next);
		}
		const editions = [...savedEditions, ...unsavedEditions];
		const [first] = editions;
		const firstInfo = editionInfo(first.title);
		const hasUpgrade =
			first.isSaved &&
			!firstInfo.isDeluxe &&
			!firstInfo.isRemaster &&
			editions.some((entry) => {
				const info = editionInfo(entry.title);
				return info.isDeluxe || info.isRemaster;
			});
		return {
			...release,
			id: first.id,
			title: first.title,
			tracks: first.tracks,
			released: first.released,
			isSaved: first.isSaved,
			hasUpgrade,
			editions,
		};
	});
};

/** Releases by followed artists from Release List's catalog, each artist's editions of one title merged. */
export const discoverReleases = (catalog: readonly Album[], saved: readonly Album[]): Release[] =>
	flagSavedReleases(groupCatalog(catalog), saved);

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
