import { dropDuplicates, RELEASE_TYPES, type Album, type Id, type ReleaseType } from "../../../shared/logic";

/** `waiting` is a release that was seen before all of its tracks were out. */
export type Entry = Album & { via: Id[]; waiting?: boolean };
export type Section = { title: string; summary: string; items: Entry[] };

export const DAY = 24 * 60 * 60 * 1000;

/** The local calendar day, as TIDAL writes release dates. */
export const isoDay = (time: number): string => {
	const date = new Date(time);
	return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
};

/** Midday keeps the weekday right in every time zone and across clock changes. */
const atMidday = (day: string) => new Date(`${day}T12:00:00`);

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const shortDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });

export const dayTitle = (day: string, today: string): string => {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day || "Unknown date";
	const date = atMidday(day);
	if (Number.isNaN(date.getTime())) return day || "Unknown date";
	const ago = Math.round((atMidday(today).getTime() - date.getTime()) / DAY);
	if (ago === 0) return `Today, ${shortDay.format(date)}`;
	if (ago === 1) return `Yesterday, ${shortDay.format(date)}`;
	if (ago > 1 && ago < 7) return `${weekday.format(date)}, ${shortDay.format(date)}`;
	return fullDay.format(date);
};

const NAMES: Record<ReleaseType, [string, string]> = { album: ["album", "albums"], ep: ["EP", "EPs"], single: ["single", "singles"] };

export const countTypes = (items: readonly Album[]): Record<ReleaseType, number> => {
	const counts = { album: 0, ep: 0, single: 0 };
	for (const { type } of items) counts[type]++;
	return counts;
};

const summarize = (items: readonly Album[]): string => {
	const counts = countTypes(items);
	return RELEASE_TYPES.filter((type) => counts[type] > 0)
		.map((type) => `${counts[type]} ${NAMES[type][counts[type] === 1 ? 0 : 1]}`)
		.join(" · ");
};

const byText = new Intl.Collator(undefined, { sensitivity: "base", numeric: true }).compare;

/** One section per day: albums first, then EPs, then singles, each by artist. */
export const toSections = (entries: readonly Entry[], oldestFirst: boolean, today: string): Section[] => {
	const days = new Map<string, Entry[]>();
	for (const entry of entries) {
		const day = days.get(entry.released);
		if (day) day.push(entry);
		else days.set(entry.released, [entry]);
	}
	const sign = oldestFirst ? 1 : -1;
	return [...days]
		.sort(([a], [b]) => (!a || !b ? Number(!a) - Number(!b) : sign * a.localeCompare(b)))
		.map(([day, items]) => ({
			title: dayTitle(day, today),
			summary: summarize(items),
			items: items.sort((a, b) => RELEASE_TYPES.indexOf(a.type) - RELEASE_TYPES.indexOf(b.type) || byText(a.artist, b.artist) || byText(a.title, b.title)),
		}));
};

/** The first `count` items in the order they are shown; headings keep their full counts. */
export const takeFirst = (sections: readonly Section[], count: number): Section[] => {
	const taken: Section[] = [];
	for (const section of sections) {
		if (count <= 0) break;
		taken.push({ ...section, items: section.items.slice(0, count) });
		count -= section.items.length;
	}
	return taken;
};

/** What is out, and what is still to come with the soonest first. */
export const splitUpcoming = (entries: readonly Entry[], today: string): { out: Entry[]; upcoming: Entry[] } => ({
	out: entries.filter(({ released }) => released <= today),
	upcoming: entries.filter(({ released }) => released > today).sort((a, b) => a.released.localeCompare(b.released) || byText(a.artist, b.artist)),
});

export const uniqueEntries = (entries: readonly Entry[], savedIds: ReadonlySet<Id>): Entry[] => dropDuplicates(entries, savedIds) as Entry[];
