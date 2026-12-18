import React from "react";

import { currentSettingsTab, settingsPage } from "@luna/ui";

import { Icon } from "./cards";
import { eyeOffIcon, refreshIcon, searchIcon, settingsIcon } from "./icons";
import {
	CUSTOM_RANGE,
	DATE_MODES,
	DATE_RANGES,
	blockName,
	decadeBlock,
	joinBlocks,
	yearBlock,
	dateRangeMode,
	dateRangeTitle,
	decadeRows,
	yearSpan,
	yearsRange,
	type CustomDates,
	type DateMode,
	type DateRange,
	type YearBlock,
} from "./range";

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

/** A button showing the range that opens a panel, which stays open until closed: pick a mode, then a preset, a year or decade, two years, or two dates. */
export const DateRangePicker = ({
	range,
	custom,
	years = [],
	onRange,
	onCustom,
}: {
	range: DateRange;
	custom: CustomDates;
	years?: readonly number[];
	onRange: (range: DateRange) => void;
	onCustom: (custom: CustomDates) => void;
}) => {
	const [open, setOpen] = React.useState(false);
	const [mode, setMode] = React.useState<DateMode>(() => dateRangeMode(range));
	const [spanStart, setSpanStart] = React.useState<YearBlock>();
	const [hovered, setHovered] = React.useState<YearBlock>();
	const box = React.useRef<HTMLDivElement>(null);
	const has = React.useMemo(() => new Set(years), [years]);
	const rows = React.useMemo(() => decadeRows(years), [years]);

	React.useEffect(() => {
		if (!open) return;
		const onDown = (event: MouseEvent) => {
			if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
		};
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};
		document.addEventListener("mousedown", onDown);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("mousedown", onDown);
			document.removeEventListener("keydown", onKey);
		};
	}, [open]);

	const toggle = () => {
		setMode(dateRangeMode(range));
		setSpanStart(undefined);
		setOpen(!open);
	};
	const pickMode = (next: DateMode) => {
		setMode(next);
		setSpanStart(undefined);
		if (next === "all") onRange(0);
		if (next === "dates") onRange(CUSTOM_RANGE);
	};
	const pick = (block: YearBlock, single: DateRange) => {
		if (mode === "year") return onRange(single);
		if (spanStart === undefined) return setSpanStart(block);
		setSpanStart(undefined);
		const { start, end } = joinBlocks(spanStart, block);
		onRange(yearsRange(start, end));
	};

	const picked = yearSpan(range);
	const shown = mode === "span" && spanStart !== undefined ? joinBlocks(spanStart, hovered ?? spanStart) : picked !== undefined && dateRangeMode(range) === mode ? picked : undefined;
	const thisYear = new Date().getFullYear();
	const lit = (year: number): boolean => shown !== undefined && year >= shown.start && year <= shown.end;
	const decadeLit = (decade: number): boolean => shown !== undefined && decade >= shown.start && Math.min(decade + 9, thisYear) <= shown.end;
	const hint =
		mode === "year"
			? "Click a year, or a decade on the left."
			: spanStart === undefined
				? "Click the first year or decade, then the last."
				: `From ${blockName(spanStart)}: click the last year or decade.`;
	const grid = mode === "year" || mode === "span";

	return (
		<div className="rl-range" ref={box}>
			<button type="button" className="rl-range-button" aria-haspopup="dialog" aria-expanded={open} title="Release date" onClick={toggle}>
				{dateRangeTitle(range, custom)} <span aria-hidden>▾</span>
			</button>
			{open && (
				<div className="rl-range-panel" role="dialog" aria-label="Release date">
					<div className="rl-range-modes" role="radiogroup">
						{DATE_MODES.map(([key, name, example]) => (
							<button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => pickMode(key)}>
								<span className="rl-range-dot" />
								<span>
									<strong>{name}</strong>
									<small>{example}</small>
								</span>
							</button>
						))}
					</div>
					{mode === "recent" && (
						<div className="rl-range-presets">
							{DATE_RANGES.filter(([key]) => key !== 0 && key !== CUSTOM_RANGE).map(([key, name]) => (
								<button key={key} type="button" className={`rl-pill${range === key ? " active" : ""}`} aria-pressed={range === key} onClick={() => onRange(key)}>
									{name}
								</button>
							))}
						</div>
					)}
					{grid && <p className="rl-range-hint">{hint}</p>}
					{grid && (
						<div className="rl-range-grid" onMouseLeave={() => setHovered(undefined)}>
							{rows.map(({ decade, years: row }) => (
								<div key={decade} className="rl-range-row">
									<button
										type="button"
										className={`rl-range-decade${decadeLit(decade) ? " on" : ""}`}
										onMouseEnter={() => setHovered(decadeBlock(decade))}
										onClick={() => pick(decadeBlock(decade), `y:${decade}s`)}
									>
										{decade}s
									</button>
									{row.map((year) =>
										year > thisYear ? (
											<span key={year} />
										) : (
											<button
												key={year}
												type="button"
												title={has.has(year) ? String(year) : `${year}: no releases`}
												className={`${has.has(year) ? "" : "none"}${lit(year) ? " on" : ""}`}
												onMouseEnter={() => setHovered(yearBlock(year))}
												onClick={() => pick(yearBlock(year), `y:${year}`)}
											>
												{String(year).slice(-2)}
											</button>
										),
									)}
								</div>
							))}
						</div>
					)}
					{mode === "dates" && (
						<div className="rl-range-presets rl-dates">
							<input type="date" aria-label="From" value={custom.from} max={custom.to || undefined} onChange={(event) => onCustom({ ...custom, from: event.target.value })} />
							<span>to</span>
							<input type="date" aria-label="To" value={custom.to} min={custom.from || undefined} onChange={(event) => onCustom({ ...custom, to: event.target.value })} />
						</div>
					)}
					<div className="rl-range-foot">
						<button type="button" className="rl-pill" onClick={() => setOpen(false)}>
							Close
						</button>
					</div>
				</div>
			)}
		</div>
	);
};

/** Shows releases by hidden artists while on; the count is how many are left out. */
export const HiddenPill = ({ on, count, onToggle }: { on: boolean; count: number; onToggle: () => void }) => (
	<button className={on ? "rl-pill active" : "rl-pill"} aria-pressed={on} title={on ? "Leave out hidden artists" : "Show releases by hidden artists"} onClick={onToggle}>
		<Icon svg={eyeOffIcon} /> Hidden <small>{count.toLocaleString()}</small>
	</button>
);
