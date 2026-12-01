import React from "react";

import { Messager, type LunaUnload } from "@luna/core";
import { LunaButtonSetting, LunaSettings } from "@luna/ui";

import { commands, host } from "./host";

export const unloads = new Set<LunaUnload>();

const page = globalThis as typeof globalThis & { libraryBadgesHost?: typeof host; libraryBadgesRunning?: boolean };
page.libraryBadgesHost = host;

/** The script watches the page for as long as it lives, so it starts once; a new version takes over when TIDAL reloads. */
if (page.libraryBadgesRunning !== true) {
	page.libraryBadgesRunning = true;
	// @ts-expect-error the userscript is plain JavaScript without exports
	await import("../../../../library-badges/library-badges.user.js");
} else {
	Messager.Info("Library Badges was updated. Reload TIDAL to use the new version.");
}

export const Settings = () => (
	<LunaSettings>
		{commands.map(({ name, run }) => (
			<LunaButtonSetting key={name} title={name} onClick={run}>
				Run
			</LunaButtonSetting>
		))}
		<LunaButtonSetting title="Reload TIDAL" desc="Starts the newest version of the script" onClick={() => location.reload()}>
			Reload
		</LunaButtonSetting>
	</LunaSettings>
);
