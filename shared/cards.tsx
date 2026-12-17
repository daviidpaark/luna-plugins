import React from "react";

import { Messager } from "@luna/core";

import { TYPE_NAMES } from "./colors";
import { checkIcon, eyeOffIcon, playIcon, plusIcon, userIcon } from "./icons";
import { artistIdOf, openAlbum, openAlbumMenu, openArtist, openArtistMenu, playAlbum, saveAlbum } from "./library";
import type { Album, Artist, Id, Release } from "./logic";
import { rememberSpot, scrollerOf, spotOf } from "./navigation";

const CHUNK = 30;

export const imageUrl = (id: string, size = 320) => `https://resources.tidal.com/images/${id.replace(/-/g, "/")}/${size}x${size}.jpg`;

export const showError = (error: unknown) => Messager.Error(error instanceof Error ? error.message : String(error));

export const Icon = ({ svg }: { svg: string }) => <span className="rl-icon" dangerouslySetInnerHTML={{ __html: svg }} />;

const dates = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const DATE_CACHE_LIMIT = 2000;
const dateCache = new Map<string, string>();
const showDate = (released: string) => {
	const cached = dateCache.get(released);
	if (cached !== undefined) return cached;
	let formatted = released;
	if (/^\d{4}-\d{2}-\d{2}$/.test(released)) {
		const date = new Date(released);
		if (!Number.isNaN(date.getTime())) formatted = dates.format(date);
	}
	if (dateCache.size >= DATE_CACHE_LIMIT) dateCache.clear();
	dateCache.set(released, formatted);
	return formatted;
};

const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;

/** How many of `total` to render: a screenful at a time, with the next chunk added as `end` comes into view. */
export const useChunks = (total: number, resetKey: string, place: string) => {
	const [shown, setShown] = React.useState(() => spotOf(place).shown ?? CHUNK);
	const [lastKey, setLastKey] = React.useState(resetKey);
	const end = React.useRef<HTMLDivElement>(null);
	const scrollRoot = React.useRef<HTMLElement | undefined>(undefined);
	const observerRef = React.useRef<IntersectionObserver | undefined>(undefined);
	if (lastKey !== resetKey) {
		setLastKey(resetKey);
		setShown(CHUNK);
	}

	React.useEffect(() => rememberSpot(place, { shown }), [place, shown]);

	React.useEffect(() => {
		const target = end.current;
		if (target === null) return;
		if (scrollRoot.current === undefined || !scrollRoot.current.isConnected) scrollRoot.current = scrollerOf(target);
		const observer = new IntersectionObserver(
			([entry]) => entry.isIntersecting && React.startTransition(() => setShown((count) => count + CHUNK)),
			{ root: scrollRoot.current ?? null, rootMargin: "1800px" },
		);
		observerRef.current = observer;
		return () => {
			observer.disconnect();
			observerRef.current = undefined;
		};
	}, [total === 0]);

	React.useEffect(() => {
		const target = end.current;
		const observer = observerRef.current;
		if (target === null || observer === undefined || shown >= total) return;
		observer.unobserve(target);
		observer.observe(target);
		return () => observer.unobserve(target);
	}, [shown, total]);

	return { shown, end };
};

export const Grid = <T extends { id: Id }>({ items, render, resetKey, place }: { items: T[]; render: (item: T) => React.ReactNode; resetKey: string; place: string }) => {
	const { shown, end } = useChunks(items.length, resetKey, place);
	return (
		<>
			<div className="rl-grid">{items.slice(0, shown).map(render)}</div>
			<div ref={end} />
		</>
	);
};

export const Placeholders = () => (
	<div className="rl-grid" aria-hidden="true">
		{Array.from({ length: 18 }, (_, index) => (
			<div key={index} className="rl-placeholder">
				<div />
				<div />
				<div />
			</div>
		))}
	</div>
);

type Menu = { release: Release; left: number; top: number };
const MENU_WIDTH = 320;
const MENU_HEIGHT = 340;

const OpenMenu = React.createContext<(menu: Menu | undefined) => void>(() => {});

/** One menu for the whole page, so it can sit beside a card and stays open until it is dismissed. */
export const EditionsMenu = ({ children }: { children: React.ReactNode }) => {
	const [menu, setMenu] = React.useState<Menu>();
	const box = React.useRef<HTMLDivElement>(null);

	React.useEffect(() => {
		if (menu === undefined) return;
		const opener = document.activeElement;
		const close = () => setMenu(undefined);
		const onPointer = (event: PointerEvent) => !box.current?.contains(event.target as Node) && close();
		const onKey = (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			event.stopPropagation();
			close();
			if (opener instanceof HTMLElement) opener.focus();
		};
		const onScroll = (event: Event) => event.target !== box.current && close();
		box.current?.querySelector("button")?.focus({ preventScroll: true });
		document.addEventListener("pointerdown", onPointer, true);
		document.addEventListener("keydown", onKey, true);
		document.addEventListener("scroll", onScroll, true);
		return () => {
			document.removeEventListener("pointerdown", onPointer, true);
			document.removeEventListener("keydown", onKey, true);
			document.removeEventListener("scroll", onScroll, true);
		};
	}, [menu]);

	return (
		<OpenMenu.Provider value={setMenu}>
			{children}
			{menu && (
				<div ref={box} className="rl-menu" role="dialog" aria-label={`Editions of ${menu.release.title}`} style={{ left: menu.left, top: menu.top, width: MENU_WIDTH, maxHeight: MENU_HEIGHT }}>
					{menu.release.editions.map((edition) => (
						<div key={edition.id} className={edition.id === menu.release.id ? "rl-edition current" : "rl-edition"}>
							<button
								className="rl-edition-open"
								onClick={() => {
									setMenu(undefined);
									openAlbum(edition.id);
								}}
							>
								<b>{edition.title}</b>
								<span>
									{plural(edition.tracks, "track")} · {edition.released.slice(0, 4)}
								</span>
							</button>
							{edition.isSaved && (
								<span title="In your library">
									<Icon svg={checkIcon} />
								</span>
							)}
							<button className="rl-edition-play" aria-label={`Play ${edition.title}`} onClick={() => playAlbum(edition.id).catch(showError)}>
								<Icon svg={playIcon} />
							</button>
						</div>
					))}
				</div>
			)}
		</OpenMenu.Provider>
	);
};

const onMenu = (open: typeof openAlbumMenu, id: Id) => (event: React.MouseEvent) => {
	event.preventDefault();
	event.stopPropagation();
	open(id, [event.clientX, event.clientY]).catch(showError);
};

const isRelease = (album: Album | Release): album is Release => "editions" in album;

const SaveButton = ({ album }: { album: Album }) => {
	const [saving, setSaving] = React.useState(false);
	return (
		<button
			className="rl-mark rl-save"
			disabled={saving}
			title="Add to your library"
			aria-label={`Add ${album.title} to your library`}
			onClick={() => {
				setSaving(true);
				saveAlbum(album);
			}}
		>
			<Icon svg={plusIcon} />
		</button>
	);
};

const ArtistLink = ({ album, name }: { album: Album; name: string }) => {
	const open = () => artistIdOf(album, name).then(openArtist).catch(showError);
	return (
		<a
			className="rl-artist"
			role="link"
			tabIndex={0}
			onClick={open}
			onKeyDown={(event) => event.key === "Enter" && open()}
			onContextMenu={(event) => {
				event.preventDefault();
				event.stopPropagation();
				const { clientX, clientY } = event;
				artistIdOf(album, name)
					.then((id) => openArtistMenu(id, [clientX, clientY]))
					.catch(showError);
			}}
		>
			{name}
		</a>
	);
};

type AlbumCardProps = { album: Album | Release; saved?: boolean; compact?: boolean; unreleased?: boolean; onHide?: (album: Album) => void };

/** `saved` shows the library mark or the save button; a discography release knows it itself. */
export const AlbumCard = React.memo(({ album, saved, compact = false, unreleased = false, onHide }: AlbumCardProps) => {
	const openMenu = React.useContext(OpenMenu);
	const release = isRelease(album) ? album : undefined;
	const isSaved = release?.isSaved ?? saved;
	return (
		<article className={compact ? "rl-card rl-compact" : "rl-card"} onContextMenu={onMenu(openAlbumMenu, album.id)} data-album-id={album.id} data-title={album.title} data-artists={album.artistNames.join("\n")}>
			<div className={compact ? "rl-art lbm-small-cover" : "rl-art"}>
				<button className="rl-cover" tabIndex={-1} aria-hidden="true" onClick={() => openAlbum(album.id)}>
					{album.cover && <img src={imageUrl(album.cover)} alt="" loading="lazy" decoding="async" />}
				</button>
				{isSaved !== undefined &&
					(isSaved ? (
						<div className="rl-mark" title="In your library">
							<Icon svg={checkIcon} />
						</div>
					) : (
						<SaveButton album={album} />
					))}
				{onHide && album.artistId !== undefined && !compact && (
					<button className="rl-hide" title={`Hide ${album.artist} from Discover and Release List`} aria-label={`Hide ${album.artist}`} onClick={() => onHide(album)}>
						<Icon svg={eyeOffIcon} />
					</button>
				)}
				{!unreleased && (
					<button className="rl-play" aria-label={`Play ${album.title}`} onClick={() => playAlbum(album.id).catch(showError)}>
						<Icon svg={playIcon} />
					</button>
				)}
			</div>
			<button className="rl-title" title={album.title} onClick={() => openAlbum(album.id)}>
				{album.title}
			</button>
			<div className="rl-line">
				<div className="rl-artists" title={album.artist}>
					{[...new Set(album.artistNames)].map((name, index) => (
						<React.Fragment key={name}>
							{index > 0 && ", "}
							<ArtistLink album={album} name={name} />
						</React.Fragment>
					))}
				</div>
				{release && release.editions.length > 1 && (
					<button
						className="rl-chip"
						aria-haspopup="dialog"
						onClick={(event) => {
							const { left, top, bottom } = event.currentTarget.getBoundingClientRect();
							const fitsBelow = bottom + 6 + MENU_HEIGHT <= window.innerHeight - 96 || top < MENU_HEIGHT + 16;
							openMenu({
								release,
								left: Math.max(8, Math.min(left, window.innerWidth - MENU_WIDTH - 16)),
								top: Math.max(8, fitsBelow ? bottom + 6 : top - MENU_HEIGHT - 6),
							});
						}}
					>
						{release.editions.length} editions
					</button>
				)}
			</div>
			<div className="rl-meta">
				<i className={`rl-dot rl-dot-${album.type}`} />
				{[TYPE_NAMES[album.type], album.tracks > 1 && plural(album.tracks, "track"), showDate(album.released)].filter(Boolean).join(" · ")}
			</div>
		</article>
	);
});

export const ArtistCard = React.memo(({ artist, onSelect }: { artist: Artist; onSelect: (artist: Artist) => void }) => (
	<article className="rl-card" data-artist-id={artist.id} onContextMenu={onMenu(openArtistMenu, artist.id)}>
		<div className="rl-art rl-round">
			<button className="rl-cover" tabIndex={-1} aria-hidden="true" onClick={() => onSelect(artist)}>
				{artist.picture ? <img src={imageUrl(artist.picture)} alt="" loading="lazy" decoding="async" /> : <Icon svg={userIcon} />}
			</button>
		</div>
		<button className="rl-title rl-center" onClick={() => onSelect(artist)}>
			{artist.name}
		</button>
	</article>
));
