import { ReactiveStore } from "@luna/core";
import { redux, TidalApi } from "@luna/lib";

import type { Progress } from "../../../shared/library";
import type { Artist, Id, ReleaseType } from "../../../shared/logic";
import { DAY, isoDay, type Entry } from "./feed";

/** `depth` is how many days back the releases were read (0 for all of them), and `read` the artists read that far. */
export type Catalog = { at: number; releases: Entry[]; depth?: number; read?: Id[] };
export type SyncResult = { catalog: Catalog; added: number; failed: number };

export const WINDOW_DAYS = 180;
/** How far back a sync reads, in days; 0 reads every release, which Random Library's Discover uses. */
export const DEPTHS = [90, 180, 365, 0];
const BATCH = 20;
const CONCURRENCY = 3;
/** TIDAL includes this many of an artist's releases, newest first. */
const INCLUDED = 20;
/** Tracks TIDAL includes with an album. */
const TRACKS = 20;
const EXTRA_PAGES = 5;
const RETRIES = 3;
/** Progress updates and IDB checkpoints are throttled so large syncs don't stall the UI or pile up writes. */
const PROGRESS_MS = 200;
const PARTIAL_UI_MS = 1000;
const CHECKPOINT_MS = 15_000;
/** TIDAL files many EPs as singles. */
const EP_TRACKS = 4;

const store = ReactiveStore.getStore("release-list");

type Ref = { id: string; type: string };
type Attributes = {
	title: string;
	version?: string | null;
	releaseDate?: string;
	numberOfItems?: number;
	albumType?: string;
	availability?: string[];
	createdAt?: string;
	explicit?: boolean;
	name?: string;
	files?: { href: string }[];
};
type Resource = Ref & { attributes: Attributes; relationships?: Record<string, { data?: Ref[] } | undefined> };
type Document = { data: Resource[]; included?: Resource[]; links?: { meta?: { nextCursor?: string } } };
type Reply = { data?: unknown; response: { ok: boolean; status: number; headers: Headers } };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const get = async (path: string, query: Record<string, unknown>, id?: string): Promise<Document> => {
	const load = TidalApi.openApi.GET as unknown as (path: string, options: unknown) => Promise<Reply>;
	const { countryCode } = redux.store.getState().session;
	for (let attempt = 0; ; attempt++) {
		const { data, response } = await load(path, { params: { path: id === undefined ? {} : { id }, query: { countryCode, ...query } } });
		if (response.ok && data !== undefined) return data as Document;
		if (attempt === RETRIES || (response.status !== 429 && response.status < 500)) throw new Error(`TIDAL returned ${response.status}`);
		await wait((Number(response.headers.get("Retry-After")) || 4 * (attempt + 1)) * 1000);
	}
};

const inParallel = async <T>(items: readonly T[], work: (item: T) => Promise<void>) => {
	const queue = [...items];
	const worker = async () => {
		for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
	};
	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
};

const batches = <T>(items: readonly T[]): T[][] => Array.from({ length: Math.ceil(items.length / BATCH) }, (_, i) => items.slice(i * BATCH, (i + 1) * BATCH));

const index = (document: Document) => new Map((document.included ?? []).map((resource) => [`${resource.type}/${resource.id}`, resource]));

const dateOf = ({ attributes }: Resource) => attributes.releaseDate?.slice(0, 10) ?? "";

const toType = ({ albumType, numberOfItems = 0 }: Attributes): ReleaseType => {
	if (albumType === "EP") return "ep";
	if (albumType === "SINGLE") return numberOfItems >= EP_TRACKS ? "ep" : "single";
	return "album";
};

const toTitle = ({ title, version }: Attributes) => {
	const suffix = version?.trim();
	return suffix && !title.toLowerCase().includes(suffix.toLowerCase()) ? `${title} (${suffix})` : title;
};

/** What can change until a release is out, which every scan reads anyway. */
const basics = (album: Resource) => ({
	title: toTitle(album.attributes),
	type: toType(album.attributes),
	tracks: album.attributes.numberOfItems ?? 0,
	released: dateOf(album),
	explicit: album.attributes.explicit ?? false,
});

type Found = { album: Resource; via: Id[] };

/** Every followed artist's releases since `cutoff`, 20 artists to a request. For artists in `read`, reading back stops at their releases in `known`. */
const scan = async (artists: readonly Artist[], cutoff: string, known: ReadonlyMap<string, Entry>, read: ReadonlySet<string>, maxPages: number, onProgress: Progress) => {
	const found = new Map<string, Found>();
	/** Artists whose older releases weren't read. */
	const partial = new Set<string>();
	/** Artists whose older releases were asked for. */
	const extended = new Set<string>();
	const failed = new Set<string>();
	const note = (artistId: string, album: Resource) => {
		if (dateOf(album) < cutoff) return;
		const known = found.get(album.id);
		if (known === undefined) found.set(album.id, { album, via: [Number(artistId)] });
		else if (!known.via.includes(Number(artistId))) known.via.push(Number(artistId));
	};
	const scanRest = async (artistId: string) => {
		let cursor: string | undefined;
		for (let page = 0; page < maxPages; page++) {
			const document = await get("/artists/{id}/relationships/albums", { include: ["albums"], ...(cursor && { "page[cursor]": cursor }) }, artistId);
			const albums = (document.included ?? []).filter(({ type }) => type === "albums");
			for (const album of albums) note(artistId, album);
			cursor = document.links?.meta?.nextCursor;
			if (cursor === undefined || albums.some((album) => dateOf(album) < cutoff)) return;
		}
	};

	let done = 0;
	await inParallel(batches(artists), async (batch) => {
		try {
			const document = await get("/artists", { "filter[id]": batch.map(({ id }) => String(id)), include: ["albums"] });
			const included = index(document);
			for (const artist of document.data) {
				const albums = (artist.relationships?.albums?.data ?? []).flatMap(({ id }) => included.get(`albums/${id}`) ?? []);
				for (const album of albums) note(artist.id, album);
				if (albums.length < INCLUDED || albums.some((album) => dateOf(album) < cutoff)) continue;
				if (read.has(artist.id) && albums.some(({ id }) => known.get(id)?.via.includes(Number(artist.id)))) partial.add(artist.id);
				else {
					extended.add(artist.id);
					await scanRest(artist.id);
				}
			}
		} catch (error) {
			console.warn("[Release List]", error);
			for (const { id } of batch) failed.add(String(id));
		}
		onProgress((done += batch.length), artists.length);
	});
	return { found, partial, extended, failed };
};

/** Credits and covers, only read for releases that weren't known. A batch that fails is tried again by the next sync. */
const describe = async (found: readonly Found[], onProgress: Progress, onPartial: (entries: Entry[]) => void): Promise<{ entries: Entry[]; missed: Set<string> }> => {
	const entries: Entry[] = [];
	/** Artists with releases in a batch that failed. */
	const missed = new Set<string>();
	let done = 0;
	let lastProgressAt = 0;
	let lastPartialAt = 0;
	await inParallel(batches(found), async (batch) => {
		const now = Date.now();
		if (now - lastPartialAt >= PARTIAL_UI_MS && entries.length > 0) {
			lastPartialAt = now;
			onPartial([...entries]);
		}
		done += batch.length;
		if (now - lastProgressAt >= PROGRESS_MS || done >= found.length) {
			lastProgressAt = now;
			onProgress(done, found.length);
		}
		const document = await get("/albums", { "filter[id]": batch.map(({ album }) => album.id), include: ["artists", "coverArt"] }).catch((error) => {
			console.warn("[Release List]", error);
		});
		if (document === undefined) {
			for (const { via } of batch) for (const id of via) missed.add(String(id));
			return;
		}
		const included = index(document);
		const viaOf = new Map(batch.map(({ album, via }) => [album.id, via]));
		for (const album of document.data) {
			const via = viaOf.get(album.id) ?? [];
			const credits = (album.relationships?.artists?.data ?? []).flatMap(({ id }) => included.get(`artists/${id}`) ?? []);
			const artistNames = credits.flatMap(({ attributes }) => attributes.name ?? []);
			const art = included.get(`artworks/${album.relationships?.coverArt?.data?.[0]?.id}`);
			entries.push({
				id: Number(album.id),
				...basics(album),
				artist: artistNames.join(", "),
				artistNames,
				artistId: Number(credits[0]?.id ?? via[0]),
				cover: art?.attributes.files?.[0]?.href.match(/\/images\/(.+)\/\d+x\d+/)?.[1].replace(/\//g, "-") ?? "",
				via,
			});
		}
	});
	return { entries, missed };
};

/** A future date often belongs to the physical edition: a release whose tracks can all be played is already out. */
const findOut = async (found: readonly Found[], today: string): Promise<Map<string, boolean>> => {
	const isOut = new Map<string, boolean>();
	const upcoming = found.filter(({ album }) => dateOf(album) > today);
	for (const { album } of upcoming) if (!album.attributes.availability?.length) isOut.set(album.id, false);
	await inParallel(batches(upcoming.filter(({ album }) => !isOut.has(album.id))), async (batch) => {
		const document = await get("/albums", { "filter[id]": batch.map(({ album }) => album.id), include: ["items"] }).catch((error) => {
			console.warn("[Release List]", error);
		});
		const included = index(document ?? { data: [] });
		for (const album of document?.data ?? []) {
			const tracks = (album.relationships?.items?.data ?? []).map(({ type, id }) => included.get(`${type}/${id}`));
			const playable = tracks.filter((track) => track?.attributes.availability?.includes("STREAM")).length;
			isOut.set(album.id, playable > 0 && playable >= Math.min(TRACKS, album.attributes.numberOfItems ?? 0));
		}
	});
	return isOut;
};

export const loadCatalog = async (): Promise<Catalog> => (await store.get<Catalog>("catalog")) ?? { at: 0, releases: [] };

export const clearCatalog = async () => {
	await Promise.all([store.del("catalog"), store.del("catalogMeta")]);
};

export const loadDepth = async (): Promise<number> => (await store.get<number>("depth")) ?? WINDOW_DAYS;
export const saveDepth = (days: number) => store.set("depth", days);

export const sync = async (artists: readonly Artist[], onScan: Progress, onDescribe: Progress, onPartial: (releases: Entry[]) => void): Promise<SyncResult> => {
	const [before, depth] = await Promise.all([loadCatalog(), loadDepth()]);
	const cutoff = depth > 0 ? isoDay(Date.now() - depth * DAY) : "";
	// A new depth reads every artist from the start once, since what lies beyond the old one was never read
	const resume = before.at > 0 && (before.depth ?? WINDOW_DAYS) === depth;
	const maxPages = depth > 0 ? EXTRA_PAGES * Math.ceil(depth / WINDOW_DAYS) : Infinity;
	const known = new Map(before.releases.map((entry) => [String(entry.id), entry]));
	const readBefore = new Set(resume ? before.read?.map(String) : []);
	const { found, partial, extended, failed } = await scan(artists, cutoff, known, readBefore, maxPages, onScan);
	if (artists.length > 0 && failed.size === artists.length) throw new Error("TIDAL didn't answer. Try again later.");
	const today = isoDay(Date.now());
	const isOut = await findOut([...found.values()], today);
	/** TIDAL doesn't say when an early release came out: it is the day it was noticed, or about when it was uploaded. */
	const dated = (entry: Entry, album: Resource): Entry => {
		const previous = known.get(album.id);
		const out = isOut.get(album.id);
		if (dateOf(album) <= today) return { ...entry, waiting: undefined };
		if (out === undefined) return previous ? { ...entry, released: previous.released, waiting: previous.waiting } : entry;
		if (!out) return { ...entry, waiting: true };
		const noticed = previous && previous.released <= today ? previous.released : previous?.waiting ? today : album.attributes.createdAt?.slice(0, 10);
		return { ...entry, released: noticed ?? today, waiting: undefined };
	};
	const kept = before.releases.flatMap((entry): Entry[] => {
		const match = found.get(String(entry.id));
		if (match) return [dated({ ...entry, ...basics(match.album), via: match.via }, match.album)];
		// Artists that weren't fully read keep what was known about them
		return entry.released >= cutoff && entry.via.some((id) => failed.has(String(id)) || partial.has(String(id))) ? [entry] : [];
	});
	const unknown = [...found.values()].filter(({ album }) => !known.has(album.id)).sort((a, b) => dateOf(b.album).localeCompare(dateOf(a.album)));
	const date = (entries: Entry[]) => entries.map((entry) => dated(entry, found.get(String(entry.id))!.album));
	const fresh: Entry[] = [];
	let datedCount = 0;
	let lastCheckpointAt = Date.now();
	let checkpointPromise: Promise<void> | undefined;
	const advanceDated = (entries: readonly Entry[]) => {
		if (entries.length <= datedCount) return;
		for (const entry of date(entries.slice(datedCount))) fresh.push(entry);
		datedCount = entries.length;
	};
	// Until this sync finishes, artists it reads further back for only have some of those releases stored
	const readSoFar = [...readBefore].filter((id) => !extended.has(id)).map(Number);
	const { entries: described, missed } = await describe(unknown, onDescribe, (entries) => {
		advanceDated(entries);
		const releases = [...fresh, ...kept];
		onPartial(releases);
		// A sync cut short by closing TIDAL picks up from here
		const now = Date.now();
		if (checkpointPromise === undefined && now - lastCheckpointAt >= CHECKPOINT_MS) {
			lastCheckpointAt = now;
			checkpointPromise = Promise.all([
				store.set<Catalog>("catalog", { at: before.at, releases, depth: before.depth, read: readSoFar }),
				store.set("catalogMeta", { at: before.at, count: releases.length }),
			])
				.then(() => undefined)
				.catch(console.error)
				.finally(() => {
					checkpointPromise = undefined;
				});
		}
	});
	advanceDated(described);
	await checkpointPromise;
	const complete = ({ id }: Artist) => !missed.has(String(id)) && (!failed.has(String(id)) || (readBefore.has(String(id)) && !extended.has(String(id))));
	const catalog: Catalog = {
		at: failed.size > 0 ? before.at : Date.now(),
		releases: [...fresh, ...kept],
		depth: failed.size > 0 ? before.depth : depth,
		// With failures the old depth stays on record, which only describes these artists when it didn't change
		read: resume || failed.size === 0 ? artists.filter(complete).map(({ id }) => Number(id)) : [],
	};
	await Promise.all([store.set("catalog", catalog), store.set("catalogMeta", { at: catalog.at, count: catalog.releases.length })]);
	return { catalog, added: before.releases.length === 0 ? 0 : fresh.length, failed: failed.size };
};

export const readView = async <T extends object>(fallback: T): Promise<T> => ({ ...fallback, ...(await store.get<Partial<T>>("view")) });
export const writeView = <T extends object>(view: T) => store.set("view", view);
