import React from "react";

import { currentSettingsTab, settingsPage } from "@luna/ui";

import { Icon } from "./cards";
import { refreshIcon, searchIcon, settingsIcon } from "./icons";

export const useDebounced = (value: string) => {
	const [settled, setSettled] = React.useState(value);
	React.useEffect(() => {
		const timer = setTimeout(() => setSettled(value), 150);
		return () => clearTimeout(timer);
	}, [value]);
	return settled;
};

export const Search = ({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) => {
	const inputRef = React.useRef<HTMLInputElement>(null);
	return (
		<div className="rl-search">
			<Icon svg={searchIcon} />
			<input ref={inputRef} type="text" inputMode="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(event) => onChange(event.target.value)} />
			{value && (
				<button
					type="button"
					className="rl-search-clear"
					aria-label="Clear search"
					title="Clear search"
					onClick={() => {
						onChange("");
						inputRef.current?.focus();
					}}
				>
					✕
				</button>
			)}
		</div>
	);
};

const openSettings = () => {
	currentSettingsTab._ = "Plugins";
	settingsPage.open();
};

export const SettingsButton = () => (
	<button className="rl-square" aria-label="Settings" title="Settings" onClick={openSettings}>
		<Icon svg={settingsIcon} />
	</button>
);

export const RefreshButton = ({ busy, onClick }: { busy: boolean; onClick: () => void }) => (
	<button className={busy ? "rl-square rl-busy" : "rl-square"} aria-label="Refresh" title="Refresh from TIDAL" disabled={busy} onClick={onClick}>
		<Icon svg={refreshIcon} />
	</button>
);

export const ProgressLine = ({ progress }: { progress?: number }) => (
	<div className="rl-progress">{progress !== undefined && <div style={{ width: `${Math.round(progress * 100)}%` }} />}</div>
);

export const Empty = ({ text, action, onClick }: { text: string; action: string; onClick: () => void }) => (
	<div className="rl-empty">
		<span>{text}</span>
		<button onClick={onClick}>{action}</button>
	</div>
);
