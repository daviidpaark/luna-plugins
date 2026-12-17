import React from "react";

import { Messager } from "@luna/core";
import { LunaButtonSetting, LunaSetting, LunaSettings } from "@luna/ui";

import { ColorSettings } from "../../../shared/colors";
import { HiddenSettings, pushReleases, ServerSettings } from "../../../shared/server";
import { clearCatalog, DEPTHS, loadCatalog, loadDepth, saveDepth } from "./catalog";

const DEPTH_LABELS: Record<number, string> = { 90: "90 days", 180: "180 days", 365: "1 year", 0: "All time" };
const initialDepth = await loadDepth();

const DepthSetting = () => {
	const [depth, setDepth] = React.useState(initialDepth);
	return (
		<LunaSetting
			title="Catalog depth"
			desc="How far back releases are read. All time loads every followed artist's whole discography, for Random Library's Discover; the first sync after a change reads everything again and takes longer."
		>
			<select
				value={depth}
				onChange={(event) => {
					const days = Number(event.target.value);
					setDepth(days);
					saveDepth(days).then(() => Messager.Info("Release List reads the new depth at the next refresh"), Messager.Error);
				}}
			>
				{DEPTHS.map((days) => (
					<option key={days} value={days}>
						{DEPTH_LABELS[days]}
					</option>
				))}
			</select>
		</LunaSetting>
	);
};

export const Settings = () => (
	<LunaSettings>
		<ColorSettings />
		<DepthSetting />
		<HiddenSettings />
		<ServerSettings onSync={async () => pushReleases((await loadCatalog()).releases, true)} />
		<LunaButtonSetting
			title="Cache"
			desc="Forget the releases found so far. They load again at the next refresh."
			onClick={() => clearCatalog().then(() => Messager.Info("Release List cache cleared"), Messager.Error)}
		>
			Clear
		</LunaButtonSetting>
	</LunaSettings>
);
