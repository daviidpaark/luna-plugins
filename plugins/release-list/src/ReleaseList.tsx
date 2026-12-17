import React from "react";

import { Messager } from "@luna/core";

import { AlbumCard, Icon, Placeholders, showError, useChunks } from "../../../shared/cards";
import { DateRangePicker, Empty, HiddenPill, ProgressLine, RefreshButton, Search, SettingsButton, useDebounced } from "../../../shared/controls";
import { hiddenArtistKey, hiddenArtistKeys } from "../../../shared/hidden";
import { checkIcon, chevronIcon } from "../../../shared/icons";
import { albumSaved, cached, libraryChanged, refreshAlbums, refreshArtists } from "../../../shared/library";
import { RELEASE_TYPES, savedIndex, searchMatcher, type Album, type Artist, type Id, type ReleaseType } from "../../../shared/logic";
import { usePlace } from "../../../shared/navigation";
import { dateRangeBounds, dateRangePhrase, dateRangeTitle, inDateRange, parseDateRange, releaseYears, widerDateRange, type Bounds, type DateRange } from "../../../shared/range";
import { pushReleases, useHiddenArtists } from "../../../shared/server";
import { loadCatalog, readView, sync, writeView, type Catalog } from "./catalog";
import { countTypes, DAY, isoDay, splitUpcoming, takeFirst, toSections, uniqueEntries, type Entry } from "./feed";

/** A range of 0 is all time: everything the catalog depth setting read. */
type View = { range: DateRange; from: string; to: string; types: ReleaseType[]; oldestFirst: boolean; showUpcoming: boolean; showHidden: boolean };

const DEFAULT_VIEW: View = { range: 30, from: "", to: "", types: RELEASE_TYPES, oldestFirst: false, showUpcoming: true, showHidden: false };
const TYPE_LABELS: Record<ReleaseType, string> = { album: "Albums", ep: "EPs", single: "Singles" };
const STALE = DAY;

const formatAgo = (time: number): string => {
	const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
	if (minutes < 1) return "just now";
	if (minutes < 60) return `${minutes} min ago`;
	if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h ago`;
	return `${Math.round(minutes / 1440)} days ago`;
};

const countReleases = (count: number) => `${count.toLocaleString()} ${count === 1 ? "release" : "releases"}`;

const sameIds = (a: readonly { id: Id }[], b: readonly { id: Id }[]): boolean => {
	if (a.length !== b.length) return false;
	const ids = new Set(a.map(({ id }) => id));
	return ids.size === b.length && b.every(({ id }) => ids.has(id));
};

type CardsProps = { items: Entry[]; isSaved: (album: Album) => boolean; unreleased?: boolean };

/** Singles follow the other cards as compact rows; unreleased ones get a full card. */
const Cards = ({ items, isSaved, unreleased = false }: CardsProps) => {
	const isCompact = ({ type }: Entry) => type === "single" && !unreleased;
	const card = (entry: Entry) => <AlbumCard key={entry.id} album={entry} saved={isSaved(entry)} compact={isCompact(entry)} unreleased={unreleased} />;
	const full = items.filter((entry) => !isCompact(entry));
	const compact = items.filter(isCompact);
	return (
		<>
			{full.length > 0 && <div className="rl-grid">{full.map(card)}</div>}
			{compact.length > 0 && <div className="rl-rows">{compact.map(card)}</div>}
		</>
	);
};

export const ReleaseList = () => {
	const place = usePlace();
	const [ready, setReady] = React.useState(false);
	const [catalog, setCatalog] = React.useState<Catalog>({ at: 0, releases: [] });
	const [saved, setSaved] = React.useState<Album[]>([]);
	const [view, setViewState] = React.useState(DEFAULT_VIEW);
	const [onlySaved, setOnlySaved] = React.useState(false);
	const [status, setStatus] = React.useState("");
	const [progress, setProgress] = React.useState<number>();
	const [input, setInput] = React.useState("");
	const query = useDebounced(input);
	const syncing = React.useRef<Promise<void>>(undefined);

	const setView = (change: Partial<View>) => {
		const next = { ...view, ...change };
		setViewState(next);
		writeView(next).catch(showError);
	};

	const refreshSaved = React.useCallback(async () => {
		const next = await refreshAlbums(await cached<Album[]>("albums", []), () => {});
		setSaved((current) => (sameIds(current, next) ? current : next));
	}, []);

	const refresh = React.useCallback(() => {
		syncing.current ??= (async () => {
			const report = (name: string, from: number, share: number) => (done: number, total: number) => {
				setStatus(`${name}, ${done.toLocaleString()} of ${total.toLocaleString()}`);
				setProgress(from + (share * done) / Math.max(1, total));
			};
			setProgress(0);
			try {
				await refreshSaved();
				const artists = await refreshArtists(await cached<Artist[]>("artists", []), report("Loading artists", 0, 0.1));
				const result = await sync(artists, report("Checking artists", 0.1, 0.4), report("Loading releases", 0.5, 0.5), (releases) =>
					React.startTransition(() => setCatalog((current) => ({ ...current, releases }))),
				);
				setCatalog(result.catalog);
				pushReleases(result.catalog.releases);
				setStatus(result.failed > 0 ? `${result.failed.toLocaleString()} artists couldn't be checked` : "");
				if (result.added > 0) Messager.Info(`Release List: ${countReleases(result.added)} added`);
			} catch (error) {
				setStatus(error instanceof Error ? error.message : String(error));
			} finally {
				syncing.current = undefined;
				setProgress(undefined);
			}
		})();
		return syncing.current;
	}, [refreshSaved]);

	React.useEffect(() => {
		let current = true;
		(async () => {
			const [known, savedAlbums, savedView] = await Promise.all([loadCatalog(), cached<Album[]>("albums", []), readView(DEFAULT_VIEW)]);
			if (!current) return;
			setCatalog(known);
			setSaved(savedAlbums);
			// Older versions saved a day count as `days`
			const { days, ...rest } = savedView as View & { days?: number };
			setViewState({ ...rest, range: parseDateRange(rest.range) ?? parseDateRange(days) ?? DEFAULT_VIEW.range });
			setReady(true);
			await (Date.now() - known.at > STALE ? refresh() : refreshSaved());
		})().catch(showError);
		const onChange = () => void refreshSaved().catch(showError);
		const onSaved = (event: Event) => {
			const album = (event as CustomEvent<Album>).detail;
			setSaved((known) => (known.some(({ id }) => id === album.id) ? known : [album, ...known]));
		};
		libraryChanged.addEventListener("change", onChange);
		albumSaved.addEventListener("saved", onSaved);
		return () => {
			current = false;
			libraryChanged.removeEventListener("change", onChange);
			albumSaved.removeEventListener("saved", onSaved);
		};
	}, [refresh, refreshSaved]);

	const today = isoDay(Date.now());
	const isSaved = React.useMemo(() => savedIndex(saved), [saved]);
	const unique = React.useMemo(() => uniqueEntries(catalog.releases, new Set(saved.map(({ id }) => id))), [catalog, saved]);
	const hiddenArtists = useHiddenArtists();
	const hiddenKeys = React.useMemo(() => hiddenArtistKeys(hiddenArtists, unique), [hiddenArtists, unique]);
	const isHidden = React.useCallback((entry: Entry) => hiddenKeys.has(hiddenArtistKey(entry)), [hiddenKeys]);
	const unhidden = React.useMemo(() => (view.showHidden || hiddenKeys.size === 0 ? unique : unique.filter((entry) => !isHidden(entry))), [unique, view.showHidden, hiddenKeys, isHidden]);
	const { out, upcoming } = React.useMemo(() => splitUpcoming(unhidden, today), [unhidden, today]);

	const activeSaved = onlySaved ? isSaved : undefined;
	const matches = React.useMemo(() => {
		const matcher = searchMatcher(query);
		return (entry: Entry) => matcher(`${entry.title} ${entry.artist}`) && (activeSaved === undefined || activeSaved(entry));
	}, [query, activeSaved]);
	const bounds = React.useMemo(() => dateRangeBounds(view.range, view), [view.range, view.from, view.to, today]);
	const years = React.useMemo(() => releaseYears(out.map(({ released }) => released)), [out]);
	const ranged = React.useMemo(() => out.filter(({ released }) => inDateRange(released, bounds)), [out, bounds]);
	const searched = React.useMemo(() => ranged.filter(matches), [ranged, matches]);
	const counts = React.useMemo(() => countTypes(searched), [searched]);
	const hiddenCount = React.useMemo(
		() => (hiddenKeys.size === 0 ? 0 : unique.filter((entry) => isHidden(entry) && entry.released <= today && inDateRange(entry.released, bounds) && view.types.includes(entry.type) && matches(entry)).length),
		[unique, hiddenKeys, isHidden, today, bounds, view.types, matches],
	);
	const visible = React.useMemo(() => searched.filter(({ type }) => view.types.includes(type)), [searched, view.types]);
	const sections = React.useMemo(() => toSections(visible, view.oldestFirst, today), [visible, view.oldestFirst, today]);
	const coming = React.useMemo(() => upcoming.filter((entry) => matches(entry) && view.types.includes(entry.type)), [upcoming, matches, view.types]);

	const { shown, end } = useChunks(visible.length, `${query}|${onlySaved}|${bounds.from}|${bounds.to}|${view.types.join()}|${view.oldestFirst}|${view.showHidden}`, place.key);
	const firstLoad = !ready || (progress !== undefined && catalog.releases.length === 0);

	const toggleType = (type: ReleaseType) => {
		const types = RELEASE_TYPES.filter((other) => (other === type) !== view.types.includes(other));
		setView({ types: types.length > 0 ? types : RELEASE_TYPES });
	};

	const renderEmpty = () => {
		if (catalog.releases.length === 0) return <Empty text={status || "No releases yet."} action="Refresh" onClick={() => void refresh()} />;
		if (view.range !== 0) {
			const hasMatches = (range: Bounds) => out.some((entry) => inDateRange(entry.released, range) && view.types.includes(entry.type) && matches(entry));
			const wider = widerDateRange(bounds, hasMatches);
			if (wider !== 0 || hasMatches({ from: "", to: "" })) {
				return <Empty text={`No releases ${dateRangePhrase(view.range)}.`} action={`Show ${dateRangeTitle(wider).toLowerCase()}`} onClick={() => setView({ range: wider })} />;
			}
		}
		const clear = () => {
			setInput("");
			setOnlySaved(false);
			setView({ types: RELEASE_TYPES });
		};
		return <Empty text="No releases match." action="Clear filters" onClick={clear} />;
	};

	const summary = status || [countReleases(visible.length), catalog.at > 0 && `checked ${formatAgo(catalog.at)}`].filter(Boolean).join(" · ");

	return (
		<div className="rl-page">
			<ProgressLine progress={progress} />
			<header className="rl-row">
				<div className="rl-name">
					<h1>Release List</h1>
					<span className="rl-sub" role="status">
						{summary}
					</span>
				</div>
				<div className="rl-actions">
					<RefreshButton busy={progress !== undefined} onClick={() => void refresh()} />
					<SettingsButton />
				</div>
			</header>
			<div className="rl-row rl-find">
				<Search value={input} onChange={setInput} placeholder="Search releases or artists" />
				<DateRangePicker range={view.range} custom={view} years={years} onRange={(range) => setView({ range })} onCustom={({ from, to }) => setView({ from, to })} />
				<select aria-label="Sort" value={String(view.oldestFirst)} onChange={(event) => setView({ oldestFirst: event.target.value === "true" })}>
					<option value="false">Newest first</option>
					<option value="true">Oldest first</option>
				</select>
				<div className="rl-pills">
					{RELEASE_TYPES.map((type) => (
						<button key={type} className={view.types.includes(type) ? "rl-pill active" : "rl-pill"} aria-pressed={view.types.includes(type)} onClick={() => toggleType(type)}>
							{TYPE_LABELS[type]} <small>{counts[type].toLocaleString()}</small>
						</button>
					))}
					<button className={onlySaved ? "rl-pill active" : "rl-pill"} aria-pressed={onlySaved} onClick={() => setOnlySaved(!onlySaved)}>
						<Icon svg={checkIcon} /> In Library
					</button>
					{hiddenArtists.length > 0 && <HiddenPill on={view.showHidden} count={hiddenCount} onToggle={() => setView({ showHidden: !view.showHidden })} />}
				</div>
			</div>
			{firstLoad && <Placeholders />}
			{!firstLoad && coming.length > 0 && (
				<section className="rl-section">
					<div className="rl-day">
						<button aria-expanded={view.showUpcoming} onClick={() => setView({ showUpcoming: !view.showUpcoming })}>
							Coming Soon <Icon svg={chevronIcon} />
						</button>
						<span className="rl-sub">{countReleases(coming.length)}</span>
					</div>
					{view.showUpcoming && <Cards items={coming} isSaved={isSaved} unreleased />}
				</section>
			)}
			{!firstLoad && visible.length === 0 && renderEmpty()}
			{!firstLoad &&
				takeFirst(sections, shown).map((section) => (
					<section key={section.title} className="rl-section">
						<div className="rl-day">
							<h2>{section.title}</h2>
							<span className="rl-sub">{section.summary}</span>
						</div>
						<Cards items={section.items} isSaved={isSaved} />
					</section>
				))}
			<div ref={end} />
		</div>
	);
};
