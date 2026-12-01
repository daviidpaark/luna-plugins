import React from "react";

import { observe, StyleTag } from "@luna/lib";
import { Page } from "@luna/ui";

import { showError } from "../../../shared/cards";
import { applyColors } from "../../../shared/colors";
import { watchFavorites } from "../../../shared/favorites";
import { calendarIcon } from "../../../shared/icons";
import { go, startNavigation } from "../../../shared/navigation";
import { addSidebarEntry, removeSidebarEntries } from "../../../shared/sidebar";
import { styles } from "../../../shared/styles";
import { unloads } from "../../../shared/unloads";
import { ReleaseList } from "./ReleaseList";

export { Settings } from "./settings";

export { unloads };

const PAGE_NAME = "ReleaseList";
const SIDEBAR_MARK = "data-release-list";

new StyleTag("release-list", unloads, styles(PAGE_NAME));
applyColors();

const page = Page.register(PAGE_NAME, unloads, <ReleaseList />);
startNavigation(page);
watchFavorites(page);

const open = () => {
	Promise.resolve(go("")).catch(showError);
};

observe<HTMLElement>(unloads, '[data-test="sidebar-collection-albums"]', (albumsLink) =>
	addSidebarEntry(albumsLink, { mark: SIDEBAR_MARK, order: 2, name: "Release List", icon: { symbol: "explore__new", fallback: calendarIcon }, onClick: open }),
);
unloads.add(() => removeSidebarEntries(SIDEBAR_MARK));
