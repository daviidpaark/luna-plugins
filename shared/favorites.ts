import type { LunaUnload } from "@luna/core";
import { redux, safeTimeout } from "@luna/lib";
import type { Page } from "@luna/ui";

import { libraryChanged } from "./library";
import { unloads } from "./unloads";

const CHANGE_DELAY = 2000;

/** Refreshes the page after something was saved or removed anywhere in TIDAL: at once when it is open, otherwise when it next opens. */
export const watchFavorites = (page: Page) => {
	let cancelPending: LunaUnload | undefined;
	let stale = false;
	const notify = () => {
		if (!page.root.isConnected) return;
		stale = false;
		libraryChanged.dispatchEvent(new Event("change"));
	};
	redux.intercept(["content/ADD_ITEMS_TO_FAVORITES_SUCCESS", "content/REMOVE_ITEMS_FROM_FAVORITES_SUCCESS"], unloads, () => {
		stale = true;
		cancelPending?.();
		cancelPending = safeTimeout(unloads, notify, CHANGE_DELAY);
	});
	redux.intercept("router/NAVIGATED", unloads, () => {
		if (stale) safeTimeout(unloads, notify, 500);
	});
};
