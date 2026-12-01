import React from "react";

import { ReactiveStore } from "@luna/core";
import { LunaButtonSetting, LunaSetting } from "@luna/ui";

import { RELEASE_TYPES, type ReleaseType } from "./logic";

export const DEFAULT_COLORS: Record<ReleaseType, string> = { album: "#eb6f92", ep: "#6ec6d8", single: "#f6c177" };
export const TYPE_NAMES: Record<ReleaseType, string> = { album: "Album", ep: "EP", single: "Single" };

/** Both plugins use the same colors. */
const settings = await ReactiveStore.getPluginStorage<{ badgeColors: Record<ReleaseType, string> }>("random-library", { badgeColors: { ...DEFAULT_COLORS } });

/** Type colors live in CSS variables, so changing one never re-renders the grid. They stay when a plugin unloads, because the other one may still use them. */
export const applyColors = () => {
	for (const type of RELEASE_TYPES) {
		document.documentElement.style.setProperty(`--rl-${type}`, settings.badgeColors[type] ?? DEFAULT_COLORS[type]);
	}
};

export const ColorSettings = () => {
	const [colors, setColors] = React.useState({ ...DEFAULT_COLORS, ...settings.badgeColors });
	const change = (next: Record<ReleaseType, string>) => {
		setColors(next);
		settings.badgeColors = next;
		applyColors();
	};
	return (
		<>
			{RELEASE_TYPES.map((type) => (
				<LunaSetting key={type} title={`${TYPE_NAMES[type]} color`}>
					<input type="color" value={colors[type]} onChange={(event) => change({ ...colors, [type]: event.target.value })} />
				</LunaSetting>
			))}
			<LunaButtonSetting title="Colors" desc="Go back to the default colors, in Random Library and Release List" onClick={() => change({ ...DEFAULT_COLORS })}>
				Reset
			</LunaButtonSetting>
		</>
	);
};
