import assert from "node:assert/strict";
import { test } from "node:test";

import { applyHiddenChanges, cleanHiddenList, hiddenArtistKey, hiddenArtistKeys, hiddenEntry, hiddenReleaseKey, mergeHiddenChanges } from "./hidden";

const release = (artistId: number | undefined, artist: string, title: string, tracks: number, editions?: { title: string; tracks: number }[]) => ({ artistId, artist, title, tracks, editions });

test("release keys drop edition words and keep the track count", () => {
	assert.equal(hiddenReleaseKey("Symphony No. 5 (2019 Remaster)", 4), "symphony no 5|4");
	assert.equal(hiddenReleaseKey("Symphony No. 5", 4), hiddenReleaseKey("Symphony No. 5 - Deluxe Edition", 4));
	assert.notEqual(hiddenReleaseKey("Symphony No. 5", 4), hiddenReleaseKey("Symphony No. 5", 5));
});

test("TIDAL artists match by id, others by name and a shared release", () => {
	const releases = [release(1, "Berliner Philharmoniker", "Symphony No. 5 (Remastered)", 4), release(2, "Zed", "X", 1), release(undefined, "Nameless", "Y", 2)];
	const spotify = { uri: "spotify:artist:abc", name: "berliner philharmoniker", releases: [hiddenReleaseKey("Symphony No. 5", 4)], hiddenAt: 1 };
	assert.deepEqual([...hiddenArtistKeys([{ uri: "tidal:artist:2", name: "Zed", releases: [], hiddenAt: 1 }], releases)], ["tidal:artist:2"]);
	assert.deepEqual([...hiddenArtistKeys([spotify], releases)], ["tidal:artist:1"]);
	assert.deepEqual([...hiddenArtistKeys([{ ...spotify, releases: [hiddenReleaseKey("Other", 4)] }], releases)], [], "a name alone is not enough");
	assert.deepEqual([...hiddenArtistKeys([{ ...spotify, name: "Nameless", releases: [hiddenReleaseKey("Y", 2)] }], releases)], ["name:nameless"]);
	assert.equal(hiddenArtistKey({ artist: "Nameless" }), "name:nameless");
});

test("entries record the artist's releases and editions, bounded", () => {
	const releases = [release(1, "A", "One", 3, [{ title: "One (Deluxe)", tracks: 5 }]), release(2, "B", "Two", 1)];
	const entry = hiddenEntry(1, "A", releases, 5);
	assert.deepEqual(entry, { uri: "tidal:artist:1", name: "A", releases: ["one|3", "one|5"], hiddenAt: 5 });
	const many = Array.from({ length: 300 }, (_, i) => release(1, "A", `Title ${i}`, 1));
	assert.equal(hiddenEntry(1, "A", many).releases.length, 200);
});

test("changes merge, newest first, and apply to a list", () => {
	const a = { uri: "tidal:artist:1", name: "A", releases: [], hiddenAt: 1 };
	const b = { uri: "tidal:artist:2", name: "B", releases: [], hiddenAt: 1 };
	const pending = mergeHiddenChanges({ add: [a], remove: [] }, { add: [], remove: [a.uri] });
	assert.deepEqual(pending, { add: [], remove: [a.uri] });
	assert.deepEqual(applyHiddenChanges([a, b], pending), [b]);
	assert.deepEqual(applyHiddenChanges([b], { add: [a], remove: [] }), [b, a]);
	assert.deepEqual(cleanHiddenList([{ uri: "x" }, { name: "no uri" }, null]), [{ uri: "x", name: "", releases: [], hiddenAt: 0 }]);
	assert.deepEqual(cleanHiddenList("nope"), []);
});
