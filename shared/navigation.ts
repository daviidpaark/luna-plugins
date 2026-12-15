import React from "react";

import { redux, safeTimeout } from "@luna/lib";
import type { Page } from "@luna/ui";

import { findRouter } from "./router";
import { unloads } from "./unloads";

export type Place = { hash: string; key: string };

let pageName: string | undefined;
const MEMORY_LIMIT = 100;

/** Scroll position and number of rendered cards of each history entry, so Back and Forward return to the same spot. */
type Spot = { top: number; shown?: number };
const spots = new Map<string, Spot>();

export const spotOf = (key: string): Spot => spots.get(key) ?? { top: 0 };
export const rememberSpot = (key: string, change: Partial<Spot>) => {
	const spot = { ...spotOf(key), ...change };
	spots.delete(key);
	spots.set(key, spot);
	if (spots.size > MEMORY_LIMIT) spots.delete(spots.keys().next().value as string);
};

const isHere = () => location.search === `?${pageName}`;
const entryKey = (): string => (history.state as { key?: string } | null)?.key ?? location.href;

/** Every view is its own history entry, so TIDAL's Back and Forward work between them. */
export const go = (hash: string) => {
	const router = findRouter();
	if (router === undefined) throw new Error("TIDAL's router isn't ready yet");
	return router.navigate(`/not-found?${pageName}${hash && `#${hash}`}`);
};

const current = (): Place => ({ hash: location.hash.slice(1), key: entryKey() });
let place = current();
const listeners = new Set<() => void>();

const update = () => {
	if (!isHere()) return;
	const next = current();
	if (next.key === place.key && next.hash === place.hash) return;
	place = next;
	for (const listener of listeners) listener();
};

export const scrollerOf = (element: HTMLElement): HTMLElement | undefined => {
	for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
		if (parent.scrollHeight > parent.clientHeight && /auto|scroll|overlay/.test(getComputedStyle(parent).overflowY)) return parent;
	}
};

/** Restores the position once the page is back in TIDAL's content area; images keep their space, so one pass is enough. */
const restore = (page: Page, key: string, attempts = 20) => {
	if (entryKey() !== key || attempts === 0) return;
	const scroller = page.root.isConnected ? scrollerOf(page.root) : undefined;
	const { top } = spotOf(key);
	if (scroller !== undefined) scroller.scrollTop = top;
	if (scroller === undefined ? top > 0 || !page.root.isConnected : Math.abs(scroller.scrollTop - top) > 2) {
		requestAnimationFrame(() => restore(page, key, attempts - 1));
	}
};

const TOP_SPACE = 16;

/** TIDAL's layout around the page varies between its versions, so the first row is placed against its header by measuring. */
const alignTop = (root: HTMLElement) => {
	const row = root.querySelector(".rl-row");
	const header = document.querySelector('[data-test="main-layout-header"]');
	const scroller = scrollerOf(root);
	if (row === null || header === null || scroller === undefined) return;
	const gap = row.getBoundingClientRect().top + scroller.scrollTop - header.getBoundingClientRect().bottom - TOP_SPACE;
	if (Math.abs(gap) > 1) root.style.marginTop = `${(parseFloat(root.style.marginTop) || 0) - gap}px`;
};

export const startNavigation = (page: Page) => {
	pageName = page.name;
	let width = -1;
	const observer = new ResizeObserver(([entry]) => {
		if (entry.contentRect.width === width) return;
		width = entry.contentRect.width;
		alignTop(page.root);
	});
	observer.observe(page.root);
	unloads.add(() => observer.disconnect());

	const onScroll = (event: Event) => {
		const scroller = event.target;
		if (!(scroller instanceof HTMLElement) || !page.root.isConnected || !scroller.contains(page.root)) return;
		if (isHere() && entryKey() === place.key) rememberSpot(place.key, { top: scroller.scrollTop });
	};
	document.addEventListener("scroll", onScroll, { capture: true, passive: true });
	unloads.add(() => document.removeEventListener("scroll", onScroll, { capture: true }));
	unloads.add(() => spots.clear());

	const settle = () => {
		if (!isHere()) return;
		// Moving between this page's own views can make TIDAL rebuild its content area, and Luna only mounts a page it wasn't already on
		const notFound = document.querySelector<HTMLElement>('[class^="_pageNotFoundError_"]');
		if (notFound !== null && (!page.root.isConnected || notFound.style.display !== "none")) (page as unknown as { addtoDOM: () => void }).addtoDOM();
		update();
		alignTop(page.root);
		restore(page, place.key);
	};
	const settleSoon = () => void safeTimeout(unloads, settle);
	redux.intercept("router/NAVIGATED", unloads, settleSoon);
	const unsubscribe = findRouter()?.subscribe(({ navigation }) => {
		if (navigation.state === "idle" && isHere() && entryKey() !== place.key) settleSoon();
	});
	if (unsubscribe) unloads.add(unsubscribe);
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => void listeners.delete(listener);
};
export const usePlace = () => React.useSyncExternalStore(subscribe, () => place);
