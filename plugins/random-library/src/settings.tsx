import React from "react";

import { Messager } from "@luna/core";
import { LunaButtonSetting, LunaSettings } from "@luna/ui";

import { ColorSettings } from "../../../shared/colors";
import { clearCache } from "../../../shared/library";

export const Settings = () => (
	<LunaSettings>
		<ColorSettings />
		<LunaButtonSetting
			title="Cache"
			desc="Forget saved albums, artists and discographies. They load again the next time Random Library opens."
			onClick={() => clearCache().then(() => Messager.Info("Random Library cache cleared"), Messager.Error)}
		>
			Clear
		</LunaButtonSetting>
	</LunaSettings>
);
