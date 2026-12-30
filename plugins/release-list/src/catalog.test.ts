import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

type Album = { id: string; artists: string[]; date: string };
type Options = { params: { path: { id?: string }; query: Record<string, unknown> } };

const PAGE = 20;
const stored = new Map<string, unknown>();
let albums: Album[] = [];
/** Requests that fail, by path and artist or album ids. */
let broken = (_path: string, _ids: string[]) => false;
let restReads: string[] = [];

const resource = ({ id, artists, date }: Album) => ({
	id,
	type: "albums",
	attributes: { title: `Album ${id}`, releaseDate: date, numberOfItems: 10, albumType: "ALBUM", availability: ["STREAM"] },
	relationships: { artists: { data: artists.map((artist) => ({ id: artist, type: "artists" })) } },
});
const by = (artist: string) => albums.filter(({ artists }) => artists.includes(artist)).sort((a, b) => b.date.localeCompare(a.date));

const GET = async (path: string, { params: { path: { id = "" }, query } }: Options) => {
	const ids = id ? [id] : (query["filter[id]"] as string[]);
	if (broken(path, ids)) return { response: { ok: false, status: 404, headers: new Headers() } };
	const reply = (data: unknown) => ({ data, response: { ok: true, status: 200, headers: new Headers() } });
	if (path === "/artists") {
		const first = ids.map((artist) => ({ artist, page: by(artist).slice(0, PAGE) }));
		return reply({
			data: first.map(({ artist, page }) => ({ id: artist, type: "artists", attributes: {}, relationships: { albums: { data: page.map((album) => ({ id: album.id, type: "albums" })) } } })),
			included: first.flatMap(({ page }) => page.map(resource)),
		});
	}
	if (path === "/albums") return reply({ data: albums.filter((album) => ids.includes(album.id)).map(resource), included: [] });
	const start = Number(query["page[cursor]"] ?? 0);
	if (start === 0) restReads.push(id);
	const page = by(id).slice(start, start + PAGE);
	return reply({ data: [], included: page.map(resource), links: { meta: start + PAGE < by(id).length ? { nextCursor: String(start + PAGE) } : {} } });
};

const store = {
	get: async (key: string) => structuredClone(stored.get(key)),
	set: async (key: string, value: unknown) => void stored.set(key, structuredClone(value)),
	del: async (key: string) => void stored.delete(key),
};
Object.assign(globalThis, {
	lunaCore: { ReactiveStore: { getStore: () => store } },
	lunaLib: { redux: { store: { getState: () => ({ session: { countryCode: "US" } }) } }, TidalApi: { openApi: { GET } } },
});
const fake = (source: string) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, format: "module", shortCircuit: true });
registerHooks({
	resolve: (specifier, context, next) => {
		if (specifier === "@luna/core") return fake("export const { ReactiveStore } = globalThis.lunaCore;");
		if (specifier === "@luna/lib") return fake("export const { redux, TidalApi } = globalThis.lunaLib;");
		return next(specifier, context);
	},
});
const { sync, loadCatalog } = await import("./catalog");

const nothing = () => {};
const run = async (...ids: number[]) => (await sync(ids.map((id) => ({ id, name: `Artist ${id}` })) as Parameters<typeof sync>[0], nothing, nothing, nothing)).catalog;
const count = (releases: { via: unknown[] }[], artist: number) => releases.filter(({ via }) => via.includes(artist)).length;
const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const discography = (artist: string, length: number): Album[] => Array.from({ length }, (_, i) => ({ id: `${artist}${String(i).padStart(3, "0")}`, artists: [artist], date: day(i + 2) }));

beforeEach(() => {
	stored.clear();
	stored.set("depth", 0);
	broken = () => false;
	restReads = [];
	albums = [...discography("1", 5), ...discography("2", 39), { id: "9000", artists: ["1", "2"], date: day(1) }];
});

test("a newly followed artist sharing a known release gets every release", async () => {
	await run(1);
	assert.equal(count((await run(1, 2)).releases, 2), 40);
});

test("an artist read before stops at the first page", async () => {
	await run(1, 2);
	restReads = [];
	albums.push({ id: "9001", artists: ["2"], date: day(0) });
	const { releases } = await run(1, 2);
	assert.deepEqual(restReads, []);
	assert.equal(count(releases, 2), 41);
});

test("a first read that fails partway is finished by the next sync", async () => {
	// A batch holds 20 artists, and a sync where every batch fails stores nothing
	const others = Array.from({ length: 20 }, (_, i) => i + 100);
	await run(1, ...others);
	broken = (path) => path === "/artists/{id}/relationships/albums";
	const cut = count((await run(1, ...others, 2)).releases, 2);
	assert.ok(cut > 0 && cut < 40);
	broken = () => false;
	assert.equal(count((await run(1, ...others, 2)).releases, 2), 40);
});

test("releases whose details failed to load are read again", async () => {
	await run(1);
	broken = (path, ids) => path === "/albums" && ids.includes("2035");
	assert.ok(count((await run(1, 2)).releases, 2) < 40);
	broken = () => false;
	assert.equal(count((await run(1, 2)).releases, 2), 40);
});

test("a catalog from before artists were tracked is read in full once", async () => {
	await run(1, 2);
	const { read, ...old } = await loadCatalog();
	assert.deepEqual(read, [1, 2]);
	stored.set("catalog", { ...old, releases: old.releases.slice(0, 15) });
	assert.equal(count((await run(1, 2)).releases, 2), 40);
	restReads = [];
	await run(1, 2);
	assert.deepEqual(restReads, []);
});
