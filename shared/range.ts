/** A number is the last N days (0 is all time, -1 is custom dates), a name is a calendar period, and "y:2019", "y:2010s" or "y:1984-2016" is a year, a decade or a span of years. */
export type DateRange = number | "this-month" | "last-month" | "this-year" | "last-year" | `y:${string}`;
export type CustomDates = { from: string; to: string };
export type Bounds = { from: string; to: string };

export const CUSTOM_RANGE = -1;

export const DATE_RANGES: readonly [DateRange, string][] = [
	[0, "All time"],
	[7, "Last 7 days"],
	[14, "Last 14 days"],
	[30, "Last 30 days"],
	[60, "Last 60 days"],
	[90, "Last 90 days"],
	["this-month", "This month"],
	["last-month", "Last month"],
	["this-year", "This year"],
	["last-year", "Last year"],
	[CUSTOM_RANGE, "Custom dates"],
];

const YEAR_RANGE = /^y:(\d{4})(?:(s)|-(\d{4}))?$/;

export type YearSpan = { start: number; end: number; kind: "year" | "decade" | "span" };

/** Start and end year of a "y:" range and whether it is a year, a decade or a span. */
export const yearSpan = (range: unknown): YearSpan | undefined => {
	const match = typeof range === "string" ? YEAR_RANGE.exec(range) : null;
	if (!match) return undefined;
	const start = Number(match[1]);
	if (start <= 0) return undefined;
	if (match[2]) return start % 10 === 0 ? { start, end: start + 9, kind: "decade" } : undefined;
	if (match[3]) return Number(match[3]) > start ? { start, end: Number(match[3]), kind: "span" } : undefined;
	return { start, end: start, kind: "year" };
};

/** The range for two clicked years, in either order. */
export const yearsRange = (a: number, b: number): DateRange => (a === b ? `y:${a}` : `y:${Math.min(a, b)}-${Math.max(a, b)}`);

/** A clicked year or decade on the picker grid. */
export type YearBlock = { start: number; end: number };

export const yearBlock = (year: number): YearBlock => ({ start: year, end: year });
export const decadeBlock = (decade: number): YearBlock => ({ start: decade, end: decade + 9 });

/** Both clicked blocks and everything between, in either order. */
export const joinBlocks = (a: YearBlock, b: YearBlock): YearBlock => ({ start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) });

/** "1984" or "1980s" */
export const blockName = ({ start, end }: YearBlock): string => (start === end ? String(start) : `${start}s`);

/** Select values and stored values arrive as text; anything unknown is undefined. */
export const parseDateRange = (value: unknown): DateRange | undefined => {
	const number = typeof value === "number" ? value : typeof value === "string" && value !== "" ? Number(value) : NaN;
	const range = Number.isNaN(number) ? value : number;
	if (yearSpan(range)) return range as DateRange;
	return DATE_RANGES.find(([key]) => key === range)?.[0];
};

/** The local calendar day, as TIDAL writes release dates. */
export const localDay = (date: Date): string =>
	[date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");

/** First and last day, both included; "" leaves that end open. */
export const dateRangeBounds = (range: DateRange, custom: Partial<CustomDates> = {}, now = new Date()): Bounds => {
	const year = now.getFullYear();
	const month = now.getMonth();
	const span = (start: Date, end: Date) => ({ from: localDay(start), to: localDay(end) });
	const years = yearSpan(range);
	if (years) return { from: `${String(years.start).padStart(4, "0")}-01-01`, to: `${String(years.end).padStart(4, "0")}-12-31` };
	if (range === "this-month") return span(new Date(year, month, 1), new Date(year, month + 1, 0));
	if (range === "last-month") return span(new Date(year, month - 1, 1), new Date(year, month, 0));
	if (range === "this-year") return span(new Date(year, 0, 1), new Date(year, 11, 31));
	if (range === "last-year") return span(new Date(year - 1, 0, 1), new Date(year - 1, 11, 31));
	if (range === CUSTOM_RANGE) return { from: custom.from ?? "", to: custom.to ?? "" };
	if (typeof range === "number" && range > 0) return { from: localDay(new Date(year, month, now.getDate() - range)), to: "" };
	return { from: "", to: "" };
};

/** Year- and month-only release dates count from their first day. */
export const releaseDay = (date: string | undefined): string => {
	const day = (date ?? "").split("T")[0];
	if (/^\d{4}$/.test(day)) return `${day}-01-01`;
	if (/^\d{4}-\d{2}$/.test(day)) return `${day}-01`;
	return day;
};

export const inDateRange = (date: string | undefined, { from, to }: Bounds): boolean => {
	if (!from && !to) return true;
	const day = releaseDay(date);
	return day !== "" && (!from || day >= from) && (!to || day <= to);
};

/** Years that have releases, newest first. */
export const releaseYears = (dates: Iterable<string | undefined>): number[] => {
	const years = new Set<number>();
	for (const date of dates) {
		const year = Number((date ?? "").slice(0, 4));
		if (year > 0) years.add(year);
	}
	return [...years].sort((a, b) => b - a);
};

/** Decades from this one back to the oldest with releases (at least the 1950s), each with its ten years. */
export const decadeRows = (years: readonly number[], now = new Date()): { decade: number; years: number[] }[] => {
	const newest = now.getFullYear();
	const oldest = Math.min(1950, ...years.map((year) => year - (year % 10)));
	const rows: { decade: number; years: number[] }[] = [];
	for (let decade = newest - (newest % 10); decade >= oldest; decade -= 10) rows.push({ decade, years: Array.from({ length: 10 }, (_, i) => decade + i) });
	return rows;
};

/** "in the last 30 days", "this month", "in the 2010s", "from 1984 to 2016", "between those dates" */
export const dateRangePhrase = (range: DateRange): string => {
	const years = yearSpan(range);
	if (years) return years.kind === "decade" ? `in the ${years.start}s` : years.kind === "span" ? `from ${years.start} to ${years.end}` : `in ${years.start}`;
	if (range === CUSTOM_RANGE) return "between those dates";
	if (range === 0) return "in all";
	if (typeof range === "number") return `in the last ${range} days`;
	return (DATE_RANGES.find(([key]) => key === range)?.[1] ?? "").toLowerCase();
};

/** What the picker button says: "All time", "Last 30 days", "2010s", "1984–2016", "2024-03-01 – now" */
export const dateRangeTitle = (range: DateRange, custom: Partial<CustomDates> = {}): string => {
	const years = yearSpan(range);
	if (years) return years.kind === "decade" ? `${years.start}s` : years.kind === "span" ? `${years.start}–${years.end}` : String(years.start);
	if (range === CUSTOM_RANGE) return custom.from || custom.to ? `${custom.from || "start"} – ${custom.to || "now"}` : "Custom dates";
	return DATE_RANGES.find(([key]) => key === range)?.[1] ?? "All time";
};

export type DateMode = "all" | "recent" | "year" | "span" | "dates";

export const DATE_MODES: readonly [DateMode, string, string][] = [
	["all", "All time", "Every release"],
	["recent", "Recent", "Last 30 days, this month, last year…"],
	["year", "Year or decade", "Ex. “1984”, “2010s”"],
	["span", "Year range", "Ex. “1984–2016”"],
	["dates", "Dates", "Ex. 2024-03-01 to 2024-05-31"],
];

export const dateRangeMode = (range: DateRange): DateMode => {
	if (range === 0) return "all";
	if (range === CUSTOM_RANGE) return "dates";
	const years = yearSpan(range);
	if (years) return years.kind === "span" ? "span" : "year";
	return "recent";
};

/** The smallest day count reaching further back than the current range that has matches, otherwise all time. */
export const widerDateRange = (current: Bounds, hasMatches: (bounds: Bounds) => boolean, now = new Date()): DateRange => {
	for (const [range] of DATE_RANGES) {
		if (typeof range !== "number" || range <= 0) continue;
		const bounds = dateRangeBounds(range, {}, now);
		if (current.from !== "" && bounds.from < current.from && hasMatches(bounds)) return range;
	}
	return 0;
};
