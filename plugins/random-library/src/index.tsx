import React from "react";

import { ContextMenu, observe, redux, StyleTag } from "@luna/lib";
import { Page } from "@luna/ui";

import { showError } from "../../../shared/cards";
import { applyColors } from "../../../shared/colors";
import { watchFavorites } from "../../../shared/favorites";
import { shuffleIcon } from "../../../shared/icons";
import { startNavigation } from "../../../shared/navigation";
import { addSidebarEntry, removeSidebarEntries } from "../../../shared/sidebar";
import { styles } from "../../../shared/styles";
import { unloads } from "../../../shared/unloads";
import { goToArtist, goToLastMode, RandomLibrary } from "./RandomLibrary";

export { Settings } from "./settings";

export { unloads };

const PAGE_NAME = "RandomLibrary";
const SIDEBAR_MARK = "data-random-library";

new StyleTag("random-library", unloads, styles(PAGE_NAME));
applyColors();

const page = Page.register(PAGE_NAME, unloads, <RandomLibrary />);
startNavigation(page);
watchFavorites(page);

observe<HTMLElement>(unloads, '[data-test="sidebar-collection-albums"]', (albumsLink) =>
	addSidebarEntry(albumsLink, {
		mark: SIDEBAR_MARK,
		order: 1,
		name: "Random Library",
		icon: { symbol: "player__shuffle", fallback: shuffleIcon },
		onClick: goToLastMode,
	}),
);
unloads.add(() => removeSidebarEntries(SIDEBAR_MARK));

const artistButton = ContextMenu.addButton(unloads);
artistButton.text = "Open in Random Library";
ContextMenu.onOpen(unloads, ({ event, contextMenu }) => {
	if (event.type !== "ARTIST") return;
	artistButton.onClick(() => {
		redux.actions["contextMenu/CLOSE"]();
		void goToArtist(event.id);
	});
	artistButton.show(contextMenu).catch(showError);
});
