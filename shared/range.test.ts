import assert from "node:assert/strict";
import { test } from "node:test";

import { dateRangeBounds, dateRangeMode, dateRangePhrase, dateRangeTitle, decadeBlock, decadeRows, inDateRange, parseDateRange, releaseDay, releaseYears, widerDateRange, yearBlock, yearsRange, joinBlocks, blockName } from "./range";

const now = new Date(2026, 11, 16, 15, 0, 0);

test("calendar periods cover whole months and years", () => {
	assert.deepEqual(dateRangeBounds("this-month", {}, now), { from: "2026-12-01", to: "2026-12-31" });
	assert.deepEqual(dateRangeBounds("last-month", {}, now), { from: "2026-11-01", to: "2026-11-30" });
	assert.deepEqual(dateRangeBounds("this-year", {}, now), { from: "2026-01-01", to: "2026-12-31" });
	assert.deepEqual(dateRangeBounds("last-year", {}, now), { from: "2025-01-01", to: "2025-12-31" });
	assert.deepEqual(dateRangeBounds("last-month", {}, new Date(2026, 0, 10)), { from: "2025-12-01", to: "2025-12-31" });
	assert.deepEqual(dateRangeBounds("last-month", {}, new Date(2026, 2, 31)), { from: "2026-02-01", to: "2026-02-28" });
});

test("day counts reach back from today and stay open at the end", () => {
	assert.deepEqual(dateRangeBounds(30, {}, now), { from: "2026-11-16", to: "" });
	assert.deepEqual(dateRangeBounds(0, {}, now), { from: "", to: "" });
	assert.deepEqual(dateRangeBounds(-1, { from: "2024-05-01" }, now), { from: "2024-05-01", to: "" });
	assert.deepEqual(dateRangeBounds(-1), { from: "", to: "" });
});

test("release dates match by day, with partial dates counting from their first day", () => {
	const december = dateRangeBounds("this-month", {}, now);
	assert.equal(inDateRange("2026-12-01", december), true);
	assert.equal(inDateRange("2026-12-31T00:00:00Z", december), true);
	assert.equal(inDateRange("2026-11-30", december), false);
	assert.equal(inDateRange("2026", december), false);
	assert.equal(inDateRange("2026-12", december), true);
	assert.equal(inDateRange("", december), false);
	assert.equal(inDateRange("", { from: "", to: "" }), true);
	assert.equal(releaseDay("2019"), "2019-01-01");
});

test("stored and selected values parse back to ranges", () => {
	assert.equal(parseDateRange("30"), 30);
	assert.equal(parseDateRange(-1), -1);
	assert.equal(parseDateRange("this-year"), "this-year");
	assert.equal(parseDateRange("45"), undefined);
	assert.equal(parseDateRange(""), undefined);
	assert.equal(parseDateRange(undefined), undefined);
});

test("phrases and wider ranges", () => {
	assert.equal(dateRangePhrase(30), "in the last 30 days");
	assert.equal(dateRangePhrase("last-month"), "last month");
	assert.equal(dateRangePhrase(-1), "between those dates");
	const releases = ["2026-10-20"];
	const hasMatches = (bounds: { from: string; to: string }) => releases.some((day) => inDateRange(day, bounds));
	assert.equal(widerDateRange(dateRangeBounds(7, {}, now), hasMatches, now), 60);
	assert.equal(widerDateRange(dateRangeBounds("last-month", {}, now), hasMatches, now), 60);
	assert.equal(widerDateRange(dateRangeBounds(90, {}, now), hasMatches, now), 0);
	assert.equal(widerDateRange({ from: "", to: "2020-01-01" }, hasMatches, now), 0);
});

test("years and decades", () => {
	assert.deepEqual(dateRangeBounds("y:2019", {}, now), { from: "2019-01-01", to: "2019-12-31" });
	assert.deepEqual(dateRangeBounds("y:2010s", {}, now), { from: "2010-01-01", to: "2019-12-31" });
	assert.equal(parseDateRange("y:1990s"), "y:1990s");
	assert.equal(parseDateRange("y:1995s"), undefined);
	assert.equal(parseDateRange("y:19"), undefined);
	assert.equal(dateRangePhrase("y:2010s"), "in the 2010s");
	assert.equal(dateRangePhrase("y:2019"), "in 2019");
	assert.equal(inDateRange("2019", dateRangeBounds("y:2010s", {}, now)), true);
	assert.equal(widerDateRange(dateRangeBounds("y:2019", {}, now), () => true, now), 0);
	assert.deepEqual(releaseYears(["2019-05-01", "2021", "", undefined, "2019"]), [2021, 2019]);
	assert.equal(parseDateRange("y:1984-2016"), "y:1984-2016");
	assert.equal(parseDateRange("y:2016-1984"), undefined);
	assert.deepEqual(dateRangeBounds("y:1984-2016", {}, now), { from: "1984-01-01", to: "2016-12-31" });
	assert.equal(yearsRange(2016, 1984), "y:1984-2016");
	assert.equal(yearsRange(2001, 2001), "y:2001");
	assert.deepEqual(joinBlocks(decadeBlock(2010), decadeBlock(1980)), { start: 1980, end: 2019 });
	assert.deepEqual(joinBlocks(yearBlock(1984), decadeBlock(1990)), { start: 1984, end: 1999 });
	assert.deepEqual(joinBlocks(yearBlock(2016), decadeBlock(1980)), { start: 1980, end: 2016 });
	assert.deepEqual(joinBlocks(decadeBlock(1980), yearBlock(1984)), { start: 1980, end: 1989 });
	assert.equal(blockName(decadeBlock(1980)), "1980s");
	assert.equal(blockName(yearBlock(1984)), "1984");
	assert.equal(dateRangePhrase("y:1984-2016"), "from 1984 to 2016");
	assert.equal(dateRangeTitle("y:1984-2016"), "1984–2016");
	assert.equal(dateRangeTitle("y:2010s"), "2010s");
	assert.equal(dateRangeTitle(30), "Last 30 days");
	assert.equal(dateRangeTitle(-1, { from: "2024-03-01" }), "2024-03-01 – now");
	assert.equal(dateRangeMode("y:2010s"), "year");
	assert.equal(dateRangeMode("y:1984-2016"), "span");
	assert.equal(dateRangeMode("last-year"), "recent");
	const rows = decadeRows([2021, 1937], now);
	assert.deepEqual(rows.map(({ decade }) => decade), [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930]);
	assert.deepEqual(rows[0].years, [2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029]);
	assert.equal(decadeRows([], now).at(-1)?.decade, 1950);
});
