import React from "react";

import { Messager } from "@luna/core";
import { LunaButtonSetting, LunaSettings } from "@luna/ui";

import { ColorSettings } from "../../../shared/colors";
import { cached, clearCache } from "../../../shared/library";
import type { Album, Artist } from "../../../shared/logic";
import { HiddenSettings, pushLibrary, ServerSettings } from "../../../shared/server";

export const Settings = () => (
	<LunaSettings>
		<ColorSettings />
		<HiddenSettings />
		<ServerSettings onSync={async () => pushLibrary(await cached<Album[]>("albums", []), await cached<Artist[]>("artists", []), true)} />
		<LunaButtonSetting
			title="Cache"
			desc="Forget saved albums, artists and discographies. They load again the next time Random Library opens."
			onClick={() => clearCache().then(() => Messager.Info("Random Library cache cleared"), Messager.Error)}
		>
			Clear
		</LunaButtonSetting>
	</LunaSettings>
);
