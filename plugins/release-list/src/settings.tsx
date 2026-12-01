import React from "react";

import { Messager } from "@luna/core";
import { LunaButtonSetting, LunaSettings } from "@luna/ui";

import { ColorSettings } from "../../../shared/colors";
import { clearCatalog } from "./catalog";

export const Settings = () => (
	<LunaSettings>
		<ColorSettings />
		<LunaButtonSetting
			title="Cache"
			desc="Forget the releases found so far. They load again at the next refresh."
			onClick={() => clearCatalog().then(() => Messager.Info("Release List cache cleared"), Messager.Error)}
		>
			Clear
		</LunaButtonSetting>
	</LunaSettings>
);
