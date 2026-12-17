import React from "react";

import { Messager } from "@luna/core";

import { AlbumCard, ArtistCard, EditionsMenu, Grid, Icon, imageUrl, Placeholders, showError } from "../../../shared/cards";
import { DateRangePicker, Empty, HiddenPill, ProgressLine, RefreshButton, Search, SettingsButton, useDebounced } from "../../../shared/controls";
import { hiddenArtistKey, hiddenArtistKeys, hiddenEntry } from "../../../shared/hidden";
import { backIcon, outIcon, playIcon, shuffleIcon } from "../../../shared/icons";
import {
	albumSaved,
	cached,
	fetchArtist,
	libraryChanged,
	loadDiscography,
	loadReleaseCatalog,
	loadReleaseCatalogMeta,
	openAlbum,
	openArtist,
	playArtist,
	refreshAlbums,
	refreshArtists,
	remember,
	type ReleaseCatalog,
} from "../../../shared/library";
import {
	applyOrder,
	countFilters,
	filterReleases,
	flagSavedReleases,
	groupCatalog,
	groupEditions,
	RELEASE_FILTERS,
	RELEASE_TYPES,
	searchMatcher,
	shuffle,
	shuffleByArtist,
	sortAlbums,
	sortArtists,
	SORTS,
	type Album,
	type Artist,
	type Id,
	type Release,
	type ReleaseFilter,
	type ReleaseType,
	type Sort,
} from "../../../shared/logic";
import { go, usePlace } from "../../../shared/navigation";
import { dateRangeBounds, dateRangePhrase, inDateRange, parseDateRange, releaseYears, type DateRange } from "../../../shared/range";
import { changeHidden, pushLibrary, useHiddenArtists } from "../../../shared/server";

type Mode = "albums" | "artists" | "discover";
type View = {
	mode: Mode;
	albumSort: Sort;
	artistSort: Sort;
	filter: ReleaseFilter;
	discoverSort: Sort;
	discoverTypes: ReleaseType[];
	discoverSaved: boolean;
	/** Show releases by hidden artists in Discover */
	discoverHidden: boolean;
	/** Release date range for Albums and Discover */
	range: DateRange;
	from: string;
	to: string;
};

const DEFAULT_VIEW: View = {
	mode: "albums",
	albumSort: "shuffle",
	artistSort: "shuffle",
	filter: "all",
	discoverSort: "shuffle",
	discoverTypes: ["album", "ep"],
	discoverSaved: false,
	discoverHidden: false,
	range: 0,
	from: "",
	to: "",
};
const MODE_LABELS: Record<Mode, string> = { albums: "Albums", artists: "Artists", discover: "Discover" };

const SORT_LABELS: Record<Sort, string> = {
	shuffle: "Shuffled",
	"name-asc": "Album A–Z",
	"name-desc": "Album Z–A",
	"artist-asc": "Artist A–Z",
	"artist-desc": "Artist Z–A",
	"date-desc": "Newest first",
	"date-asc": "Oldest first",
};
const ARTIST_SORTS: Sort[] = ["shuffle", "artist-asc", "artist-desc"];

const FILTER_LABELS: Record<ReleaseFilter, string> = {
	all: "All",
	saved: "In Library",
	album: "Albums",
	ep: "EPs",
	single: "Singles",
	editions: "Editions",
};

const pick = <T,>(items: readonly T[]): T | undefined => items[Math.floor(Math.random() * items.length)];
const sameIds = (a: readonly { id: Id }[], b: readonly { id: Id }[]): boolean => {
	if (a.length !== b.length) return false;
	const ids = new Set(a.map(({ id }) => id));
	return ids.size === b.length && b.every(({ id }) => ids.has(id));
};

const SortSelect = ({ value, options, onChange }: { value: Sort; options: readonly Sort[]; onChange: (sort: Sort) => void }) => (
	<select aria-label="Sort" value={value} onChange={(event) => onChange(event.target.value as Sort)}>
		{options.map((sort) => (
			<option key={sort} value={sort}>
				{SORT_LABELS[sort]}
			</option>
		))}
	</select>
);

const Discography = ({
	artist,
	saved,
	filter,
	refreshToken,
	place,
	onFilter,
	actions,
}: {
	artist: Artist;
	saved: Album[];
	filter: ReleaseFilter;
	refreshToken: number;
	place: string;
	onFilter: (filter: ReleaseFilter) => void;
	actions: React.ReactNode;
}) => {
	const [albums, setAlbums] = React.useState<Album[]>();
	const [error, setError] = React.useState("");
	const [input, setInput] = React.useState("");
	const query = useDebounced(input);
	const lastToken = React.useRef(refreshToken);

	React.useEffect(() => {
		let current = true;
		const force = lastToken.current !== refreshToken;
		lastToken.current = refreshToken;
		setError("");
		loadDiscography(artist.id, force).then(
			(next) => current && setAlbums(next),
			(reason) => current && setError(reason instanceof Error ? reason.message : String(reason)),
		);
		return () => {
			current = false;
		};
	}, [artist.id, refreshToken]);

	const releases = React.useMemo(() => groupEditions(albums ?? [], saved), [albums, saved]);
	const counts = React.useMemo(() => countFilters(releases), [releases]);
	const visible = React.useMemo(() => {
		const matches = searchMatcher(query);
		return filterReleases(releases, filter).filter(({ title }) => matches(title));
	}, [releases, filter, query]);

	const summary = albums ? `${releases.length.toLocaleString()} releases` : "Loading discography";

	return (
		<>
			<header className="rl-row">
				<div className="rl-who">
					<button className="rl-square" aria-label="All artists" title="All artists" onClick={() => void goToMode("artists")}>
						<Icon svg={backIcon} />
					</button>
					{artist.picture && <img src={imageUrl(artist.picture)} alt="" />}
					<div>
						<h1>
							<button title="Open the TIDAL page" onClick={() => openArtist(artist.id)}>
								{artist.name} <Icon svg={outIcon} />
							</button>
						</h1>
						<span className="rl-sub">{summary}</span>
					</div>
				</div>
				<div className="rl-actions">
					<button className="rl-main" onClick={() => playArtist(artist.id).catch(showError)}>
						<Icon svg={playIcon} /> Play
					</button>
					{actions}
				</div>
			</header>
			<div className="rl-row rl-filters">
				<div className="rl-pills">
					{RELEASE_FILTERS.map((key) => (
						<button key={key} className={`rl-pill${filter === key ? " active" : ""}${counts[key] === 0 ? " empty" : ""}`} aria-pressed={filter === key} onClick={() => onFilter(key)}>
							{FILTER_LABELS[key]} <small>{counts[key]}</small>
						</button>
					))}
				</div>
				<Search value={input} onChange={setInput} placeholder="Search releases" />
			</div>
			{error && <p className="rl-message">{error}</p>}
			{!albums && !error && <Placeholders />}
			{albums && visible.length === 0 && (
				<Empty
					text={releases.length === 0 ? "TIDAL lists no releases for this artist." : "No releases match."}
					action={releases.length === 0 ? "Open the TIDAL page" : "Show all releases"}
					onClick={() => {
						if (releases.length === 0) return openArtist(artist.id);
						setInput("");
						onFilter("all");
					}}
				/>
			)}
			<Grid items={visible} place={place} resetKey={`${filter}|${query}`} render={(release) => <AlbumCard key={release.id} album={release} />} />
		</>
	);
};

const goToMode = (mode: Mode) => go(mode);
export const goToArtist = (id: Id) => go(`artist/${encodeURIComponent(id)}`);

const parsePlace = (hash: string): { mode: Mode; artistId?: string } => {
	const [name, id] = hash.split("/");
	if (name === "artist" && id) return { mode: "artists", artistId: decodeURIComponent(id) };
	return { mode: name === "artists" || name === "discover" ? name : "albums" };
};

export const goToLastMode = () => {
	cached<Partial<View>>("view", {})
		.then(({ mode }) => goToMode(mode ?? "albums"))
		.catch(showError);
};

const openArtistView = (artist: Artist) => void goToArtist(artist.id);

/** Followed artists are known already; one reached through history after unfollowing is looked up. */
const useArtist = (id: string | undefined, artists: Artist[]): Artist | undefined => {
	const [fetched, setFetched] = React.useState<Artist>();
	const known = id === undefined ? undefined : artists.find((artist) => String(artist.id) === id);
	React.useEffect(() => {
		if (id === undefined || known !== undefined) return;
		let current = true;
		fetchArtist(id).then((artist) => current && setFetched(artist), showError);
		return () => {
			current = false;
		};
	}, [id, known]);
	return known ?? (fetched !== undefined && String(fetched.id) === id ? fetched : undefined);
};

export const RandomLibrary = () => {
	const { hash, key } = usePlace();
	const place = { ...parsePlace(hash), key };
	const [ready, setReady] = React.useState(false);
	const [view, setViewState] = React.useState(DEFAULT_VIEW);
	const [albums, setAlbums] = React.useState<Album[]>([]);
	const [savedAlbums, setSavedAlbums] = React.useState<Album[]>([]);
	const [artists, setArtists] = React.useState<Artist[]>([]);
	const [status, setStatus] = React.useState("");
	const [progress, setProgress] = React.useState<number>();
	const [albumInput, setAlbumInput] = React.useState("");
	const [artistInput, setArtistInput] = React.useState("");
	const [refreshToken, setRefreshToken] = React.useState(0);
	const [shuffles, setShuffles] = React.useState(0);
	const [discoverShuffles, setDiscoverShuffles] = React.useState(0);
	const [catalog, setCatalog] = React.useState<ReleaseCatalog>();
	const [discoverInput, setDiscoverInput] = React.useState("");
	const discoverQuery = useDebounced(discoverInput);
	const page = React.useRef<HTMLDivElement>(null);
	const albumQuery = useDebounced(albumInput);
	const artistQuery = useDebounced(artistInput);
	const artist = useArtist(place.artistId, artists);
	const library = React.useRef({ albums, artists });
	const refreshing = React.useRef<Promise<void>>(undefined);
	const catalogRef = React.useRef<ReleaseCatalog>(undefined);
	const lastDiscoverRefresh = React.useRef(refreshToken);
	library.current = { albums, artists };
	catalogRef.current = catalog;

	const setView = React.useCallback((change: Partial<View>) => {
		setViewState((current) => {
			const next = { ...current, ...change };
			remember("view", next).catch(showError);
			return next;
		});
	}, []);

	const arrange = React.useCallback((nextAlbums: Album[], nextArtists: Artist[]) => {
		setAlbums(nextAlbums);
		setArtists(nextArtists);
		remember("albumOrder", nextAlbums.map(({ id }) => id)).catch(showError);
		remember("artistOrder", nextArtists.map(({ id }) => id)).catch(showError);
	}, []);

	const refresh = React.useCallback(() => {
		refreshing.current ??= (async () => {
			setProgress(0);
			try {
				const [knownAlbums, knownArtists] = [await cached<Album[]>("albums", []), await cached<Artist[]>("artists", [])];
				const nextAlbums = await refreshAlbums(knownAlbums, (done, total) => {
					setStatus(`Loading albums, ${done.toLocaleString()} of ${total.toLocaleString()}`);
					setProgress(done / total);
				});
				const nextArtists = await refreshArtists(knownArtists, (done, total) => {
					setStatus(`Loading artists, ${done.toLocaleString()} of ${total.toLocaleString()}`);
					setProgress(done / total);
				});
				const order = (items: { id: Id }[]) => items.map(({ id }) => id);
				arrange(applyOrder(nextAlbums, order(library.current.albums)), applyOrder(nextArtists, order(library.current.artists)));
				setSavedAlbums((current) => (sameIds(current, nextAlbums) ? current : nextAlbums));
				setStatus("");
				pushLibrary(nextAlbums, nextArtists);
			} catch (error) {
				setStatus(error instanceof Error ? error.message : String(error));
			} finally {
				refreshing.current = undefined;
				setProgress(undefined);
			}
		})();
		return refreshing.current;
	}, [arrange]);

	React.useEffect(() => {
		let current = true;
		(async () => {
			const [initialAlbums, savedArtists, albumOrder, artistOrder, savedView] = await Promise.all([
				cached<Album[]>("albums", []),
				cached<Artist[]>("artists", []),
				cached<Id[]>("albumOrder", []),
				cached<Id[]>("artistOrder", []),
				cached<Partial<View>>("view", {}),
			]);
			if (!current) return;
			setAlbums(applyOrder(initialAlbums, albumOrder));
			setSavedAlbums(initialAlbums);
			setArtists(applyOrder(savedArtists, artistOrder));
			setViewState({ ...DEFAULT_VIEW, ...savedView, range: parseDateRange(savedView.range) ?? DEFAULT_VIEW.range });
			setReady(true);
			await refresh();
		})().catch(showError);
		const onChange = () => void refresh();
		const onSaved = (event: Event) => {
			const album = (event as CustomEvent<Album>).detail;
			setAlbums((known) => (known.some(({ id }) => id === album.id) ? known : [album, ...known]));
			setSavedAlbums((known) => (known.some(({ id }) => id === album.id) ? known : [album, ...known]));
		};
		libraryChanged.addEventListener("change", onChange);
		albumSaved.addEventListener("saved", onSaved);
		return () => {
			current = false;
			libraryChanged.removeEventListener("change", onChange);
			albumSaved.removeEventListener("saved", onSaved);
		};
	}, [refresh]);

	const bounds = React.useMemo(() => dateRangeBounds(view.range, view), [view.range, view.from, view.to]);
	const rangeKey = `${bounds.from}|${bounds.to}`;
	const albumYears = React.useMemo(() => releaseYears(albums.map(({ released }) => released)), [albums]);
	const visibleAlbums = React.useMemo(() => {
		const matches = searchMatcher(albumQuery);
		return sortAlbums(albums, view.albumSort).filter(({ title, artist, released }) => inDateRange(released, bounds) && matches(`${title} ${artist}`));
	}, [albums, albumQuery, view.albumSort, bounds]);
	const visibleArtists = React.useMemo(() => {
		const matches = searchMatcher(artistQuery);
		return sortArtists(artists, view.artistSort).filter(({ name }) => matches(name));
	}, [artists, artistQuery, view.artistSort]);

	// Discover reads Release List's catalog once, then checks lightweight metadata on tab switches
	React.useEffect(() => {
		if (place.mode !== "discover") return;
		let current = true;
		const forced = lastDiscoverRefresh.current !== refreshToken;
		lastDiscoverRefresh.current = refreshToken;
		(async () => {
			if (!forced && catalogRef.current !== undefined) {
				const meta = await loadReleaseCatalogMeta();
				if (!current) return;
				if (meta === undefined || (meta.at === catalogRef.current.at && meta.count === catalogRef.current.total)) return;
			}
			const next = await loadReleaseCatalog();
			if (!current) return;
			React.startTransition(() =>
				setCatalog((prev) => (prev !== undefined && prev.at === next.at && prev.total === next.total ? prev : next)),
			);
		})().catch(showError);
		return () => {
			current = false;
		};
	}, [place.mode, refreshToken]);

	const discoverYears = React.useMemo(() => releaseYears(catalog?.releases.map(({ released }) => released) ?? []), [catalog]);
	const discoverGrouped = React.useMemo(() => groupCatalog(catalog?.releases ?? []), [catalog]);
	const discoverShuffled = React.useMemo(() => shuffleByArtist(discoverGrouped), [discoverGrouped, discoverShuffles]);
	const hiddenArtists = useHiddenArtists(place.mode === "discover");
	const hiddenKeys = React.useMemo(() => hiddenArtistKeys(hiddenArtists, discoverGrouped), [hiddenArtists, discoverGrouped]);
	const hideArtist = React.useCallback(
		(album: Album) => {
			if (album.artistId === undefined) return;
			changeHidden({ add: [hiddenEntry(album.artistId, album.artist, discoverGrouped)], remove: [] });
			Messager.Info(`Hid ${album.artist}. Restore in Settings > Hidden.`);
		},
		[discoverGrouped],
	);
	// Saved state is layered on top of the shuffled list, so saving an album doesn't regroup or reshuffle
	const discoverRanged = React.useMemo(
		() => flagSavedReleases(discoverShuffled, savedAlbums).filter(({ released }) => inDateRange(released, bounds)),
		[discoverShuffled, savedAlbums, bounds],
	);
	const discoverPool = React.useMemo(
		() => (view.discoverHidden || hiddenKeys.size === 0 ? discoverRanged : discoverRanged.filter((release) => !hiddenKeys.has(hiddenArtistKey(release)))),
		[discoverRanged, hiddenKeys, view.discoverHidden],
	);
	const discoverCounts = React.useMemo(() => {
		const counts = { album: 0, ep: 0, single: 0, saved: 0, hidden: 0 };
		for (const release of discoverPool) {
			if (view.discoverSaved || !release.isSaved) counts[release.type]++;
			if (release.isSaved && view.discoverTypes.includes(release.type)) counts.saved++;
		}
		if (hiddenKeys.size > 0) {
			for (const release of discoverRanged) {
				if (hiddenKeys.has(hiddenArtistKey(release)) && view.discoverTypes.includes(release.type) && (view.discoverSaved || !release.isSaved)) counts.hidden++;
			}
		}
		return counts;
	}, [discoverPool, discoverRanged, hiddenKeys, view.discoverSaved, view.discoverTypes]);
	const visibleDiscover = React.useMemo(() => {
		const matches = searchMatcher(discoverQuery);
		const list = discoverPool.filter(
			(release) => view.discoverTypes.includes(release.type) && (view.discoverSaved || !release.isSaved) && matches(`${release.title} ${release.artist}`),
		);
		return view.discoverSort === "shuffle" ? list : (sortAlbums(list, view.discoverSort) as Release[]);
	}, [discoverPool, discoverQuery, view.discoverTypes, view.discoverSaved, view.discoverSort]);

	React.useEffect(() => {
		if (ready && view.mode !== place.mode) setView({ mode: place.mode });
	}, [ready, place.mode, view.mode, setView]);

	const inArtist = place.artistId !== undefined;
	const inAlbums = place.mode === "albums" && !inArtist;
	const inDiscover = place.mode === "discover";
	const visible = inAlbums ? visibleAlbums : inDiscover ? visibleDiscover : visibleArtists;
	const searching = inAlbums ? albumQuery : inDiscover ? discoverQuery : artistQuery;
	const firstLoad = !ready || (inDiscover ? catalog === undefined : progress !== undefined && (inAlbums ? albums : artists).length === 0);
	const refreshAll = () => {
		if (inArtist || inDiscover) setRefreshToken((token) => token + 1);
		void refresh();
	};
	const toggleType = (type: ReleaseType) => {
		const on = view.discoverTypes.includes(type);
		setView({ discoverTypes: RELEASE_TYPES.filter((each) => (each === type ? !on : view.discoverTypes.includes(each))) });
	};

	const shuffleGrid = () => {
		if (inDiscover) {
			if (view.discoverSort !== "shuffle") setView({ discoverSort: "shuffle" });
			setDiscoverShuffles((value) => value + 1);
		} else if (inAlbums) {
			if (view.albumSort !== "shuffle") setView({ albumSort: "shuffle" });
			arrange(shuffle(albums), artists);
			setShuffles((value) => value + 1);
		} else {
			if (view.artistSort !== "shuffle") setView({ artistSort: "shuffle" });
			arrange(albums, shuffle(artists));
			setShuffles((value) => value + 1);
		}
		page.current?.scrollIntoView({ block: "start" });
	};
	const randomArtist = () => {
		const pool = inArtist ? artists : visibleArtists;
		const others = pool.filter(({ id }) => String(id) !== place.artistId);
		const next = pick(others.length > 0 ? others : pool);
		if (next !== undefined) openArtistView(next);
	};
	const randomAlbum = () => {
		const album = pick(visibleAlbums);
		if (album) void openAlbum(album.id);
	};
	/** A random artist first, so a large discography isn't favored, then one of their releases. */
	const randomRelease = () => {
		const byArtist = new Map<Id, Release[]>();
		for (const release of visibleDiscover) {
			const key = release.artistId ?? release.artist;
			const list = byArtist.get(key);
			if (list) list.push(release);
			else byArtist.set(key, [release]);
		}
		const release = pick(pick([...byArtist.values()]) ?? []);
		if (release) void openAlbum(release.id);
	};

	const rangePicker = <DateRangePicker range={view.range} custom={view} years={inAlbums ? albumYears : discoverYears} onRange={(range) => setView({ range })} onCustom={({ from, to }) => setView({ from, to })} />;
	const ranged = view.range !== 0 && (inAlbums || inDiscover);

	const upkeep = (
		<>
			<RefreshButton busy={progress !== undefined} onClick={refreshAll} />
			<SettingsButton />
		</>
	);

	if (inArtist) {
		return (
			<EditionsMenu>
				<div className="rl-page" ref={page}>
					<ProgressLine progress={progress} />
					{artist ? (
						<Discography
							key={place.key}
							artist={artist}
							place={place.key}
							saved={savedAlbums}
							filter={view.filter}
							refreshToken={refreshToken}
							onFilter={(filter) => setView({ filter })}
							actions={
								<>
									<button disabled={artists.length === 0} onClick={randomArtist}>
										<Icon svg={shuffleIcon} /> Random artist
									</button>
									{upkeep}
								</>
							}
						/>
					) : (
						<Placeholders />
					)}
				</div>
			</EditionsMenu>
		);
	}

	return (
		<div className="rl-page" ref={page}>
			<ProgressLine progress={progress} />
			<header className="rl-row">
				<div className="rl-name">
					<h1>Random Library</h1>
					<div className="rl-modes">
						{(["albums", "artists", "discover"] as const).map((mode) => (
							<button key={mode} className={place.mode === mode ? "active" : ""} aria-pressed={place.mode === mode} onClick={() => void goToMode(mode)}>
								{MODE_LABELS[mode]}
							</button>
						))}
					</div>
				</div>
				<div className="rl-actions">
					<button className="rl-main" disabled={visible.length === 0} onClick={shuffleGrid}>
						<Icon svg={shuffleIcon} /> Shuffle
					</button>
					<button disabled={visible.length === 0} onClick={inAlbums ? randomAlbum : inDiscover ? randomRelease : randomArtist}>
						{inAlbums ? "Random album" : inDiscover ? "Random release" : "Random artist"}
					</button>
					{upkeep}
				</div>
			</header>
			<div className="rl-row rl-find">
				{inAlbums ? (
					<>
						<Search value={albumInput} onChange={setAlbumInput} placeholder="Search albums or artists" />
						<SortSelect value={view.albumSort} options={SORTS} onChange={(albumSort) => setView({ albumSort })} />
						{rangePicker}
					</>
				) : inDiscover ? (
					<>
						<Search value={discoverInput} onChange={setDiscoverInput} placeholder="Search releases or artists" />
						<SortSelect value={view.discoverSort} options={SORTS} onChange={(discoverSort) => setView({ discoverSort })} />
						{rangePicker}
					</>
				) : (
					<>
						<Search value={artistInput} onChange={setArtistInput} placeholder="Search artists" />
						<SortSelect value={view.artistSort} options={ARTIST_SORTS} onChange={(artistSort) => setView({ artistSort })} />
					</>
				)}
				<span className="rl-sub">
					{status || `${visible.length.toLocaleString()} ${inAlbums ? "albums" : inDiscover ? (view.discoverSaved ? "releases" : "unsaved releases") : "artists"}`}
				</span>
			</div>
			{inDiscover && (
				<div className="rl-row rl-filters">
					<div className="rl-pills">
						{RELEASE_TYPES.map((type) => {
							const on = view.discoverTypes.includes(type);
							return (
								<button key={type} className={`rl-pill${on ? " active" : ""}${discoverCounts[type] === 0 ? " empty" : ""}`} aria-pressed={on} onClick={() => toggleType(type)}>
									{FILTER_LABELS[type]} <small>{discoverCounts[type]}</small>
								</button>
							);
						})}
						<button
							className={`rl-pill${view.discoverSaved ? " active" : ""}`}
							aria-pressed={view.discoverSaved}
							title={`${view.discoverSaved ? "Hide" : "Show"} releases already in your collection`}
							onClick={() => setView({ discoverSaved: !view.discoverSaved })}
						>
							{FILTER_LABELS.saved} <small>{discoverCounts.saved}</small>
						</button>
						{hiddenArtists.length > 0 && <HiddenPill on={view.discoverHidden} count={discoverCounts.hidden} onToggle={() => setView({ discoverHidden: !view.discoverHidden })} />}
					</div>
				</div>
			)}
			{firstLoad && <Placeholders />}
			{!firstLoad && visible.length === 0 && searching && (
				<Empty
					text={`Nothing matches "${inAlbums ? albumInput : inDiscover ? discoverInput : artistInput}".`}
					action="Clear search"
					onClick={() => (inAlbums ? setAlbumInput("") : inDiscover ? setDiscoverInput("") : setArtistInput(""))}
				/>
			)}
			{!firstLoad && visible.length === 0 && !searching && ranged && !(inDiscover && catalog?.releases.length === 0) && (
				<Empty text={`No ${inAlbums ? "albums" : "releases"} ${dateRangePhrase(view.range)}.`} action="Show all time" onClick={() => setView({ range: 0 })} />
			)}
			{!firstLoad && visible.length === 0 && !searching && !ranged && inDiscover && (
				catalog?.releases.length === 0 ? (
					<Empty text="Discover is built from Release List's releases. Open Release List and let it sync, then refresh here." action="Refresh" onClick={refreshAll} />
				) : (
					<Empty text="No releases of these types." action="Show all types" onClick={() => setView({ discoverTypes: [...RELEASE_TYPES] })} />
				)
			)}
			{!firstLoad && visible.length === 0 && !searching && !ranged && !inDiscover && (
				<Empty text={inAlbums ? "You haven't saved any albums on TIDAL yet." : "You don't follow any artists on TIDAL yet."} action="Refresh" onClick={refreshAll} />
			)}
			{inDiscover ? (
				<EditionsMenu>
					<Grid
						key={place.key}
						place={place.key}
						items={visibleDiscover}
						resetKey={`${discoverQuery}|${view.discoverSort}|${view.discoverTypes.join()}|${view.discoverSaved}|${view.discoverHidden}|${discoverShuffles}|${rangeKey}`}
						render={(release) => <AlbumCard key={release.id} album={release} onHide={view.discoverHidden && hiddenKeys.has(hiddenArtistKey(release)) ? undefined : hideArtist} />}
					/>
				</EditionsMenu>
			) : inAlbums ? (
				<Grid
					key={place.key}
					place={place.key}
					items={visibleAlbums}
					resetKey={`${albumQuery}|${view.albumSort}|${shuffles}|${rangeKey}`}
					render={(album) => <AlbumCard key={album.id} album={album} />}
				/>
			) : (
				<Grid
					key={place.key}
					place={place.key}
					items={visibleArtists}
					resetKey={`${artistQuery}|${view.artistSort}|${shuffles}`}
					render={(item) => <ArtistCard key={item.id} artist={item} onSelect={openArtistView} />}
				/>
			)}
		</div>
	);
};
