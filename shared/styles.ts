/** Both plugins add these styles, so each page keeps them when the other plugin is off. */
export const styles = (pageName: string) => `
#luna-page-${pageName} { width: 100%; }
/* Luna adds the page after TIDAL's own elements, whose grid rows and footer would leave a gap above it */
:has(> #luna-page-${pageName}) { display: block !important; }
:has(> #luna-page-${pageName}) > :not(#luna-page-${pageName}) { display: none !important; }
.rl-page { --rl-surface: #1d1d22; --rl-overlay: #2c2c32; --rl-high: #3d3d45; --rl-subtle: #a6a6aa; --rl-text: #fff; position: relative; min-height: 100%; padding: 16px 24px 24px; color: var(--rl-text); font-size: 14px; line-height: 1.35; }
.rl-page *, .rl-menu * { box-sizing: border-box; }
.rl-page button, .rl-page input, .rl-page select, .rl-menu button { font: inherit; color: inherit; }
.rl-page button, .rl-menu button { border: 0; background: none; padding: 0; text-align: left; cursor: pointer; }
.rl-page :focus-visible, .rl-menu :focus-visible { outline: 2px solid var(--rl-text); outline-offset: 2px; }
.rl-icon, .rl-icon svg { display: inline-flex; width: 1.15em; height: 1.15em; flex: none; }
.rl-sub { color: var(--rl-subtle); white-space: nowrap; }
.rl-message { padding: 16px 0; color: var(--rl-subtle); }

.rl-progress { position: absolute; inset: 0 0 auto; height: 3px; }
.rl-progress div { height: 3px; border-radius: 2px; background: var(--rl-text); transition: width .2s; }

.rl-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; margin-bottom: 16px; }
.rl-name, .rl-who { display: flex; flex: 1 1 auto; flex-wrap: wrap; align-items: center; gap: 10px 24px; min-width: 0; }
.rl-who { flex-wrap: nowrap; gap: 14px; }
.rl-who img { width: 56px; height: 56px; flex: none; border-radius: 50%; object-fit: cover; }
.rl-who > div { min-width: 0; }
.rl-page h1 { margin: 0; font-size: 26px; line-height: 1.2; font-weight: 800; letter-spacing: -.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rl-page h1 button:hover { text-decoration: underline; }
.rl-page h1 .rl-icon { width: .7em; height: .7em; color: var(--rl-subtle); }
.rl-page h1 .rl-icon svg { width: 100%; height: 100%; }

.rl-modes { display: inline-flex; padding: 3px; border-radius: 12px; background: var(--rl-surface); }
.rl-page .rl-modes button { min-height: 34px; padding: 6px 14px; border-radius: 9px; color: var(--rl-subtle); font-weight: 700; }
.rl-page .rl-modes button:hover { color: var(--rl-text); }
.rl-page .rl-modes button.active { background: var(--rl-text); color: #000; }

.rl-actions, .rl-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.rl-page .rl-actions button, .rl-page .rl-pill, .rl-page .rl-empty button, .rl-page input, .rl-page select { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 40px; padding: 8px 16px; border: 0; border-radius: 10px; background: var(--rl-overlay); font-weight: 600; white-space: nowrap; }
.rl-page .rl-actions button, .rl-page .rl-pill, .rl-page .rl-empty button { transition: background .15s; }
.rl-page .rl-actions button:hover:not(:disabled), .rl-page .rl-pill:hover, .rl-page .rl-empty button:hover { background: var(--rl-high); }
.rl-page button:disabled { opacity: .45; cursor: default; }
.rl-page .rl-actions .rl-main { padding: 8px 22px; background: var(--rl-text); color: #000; }
.rl-page .rl-actions .rl-main:hover:not(:disabled) { background: #d8d8dc; }
.rl-page .rl-square, .rl-page .rl-actions .rl-square { display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; flex: none; padding: 0; border-radius: 50%; background: none; color: var(--rl-subtle); font-size: 17px; }
.rl-page .rl-square:hover:not(:disabled), .rl-page .rl-actions .rl-square:hover:not(:disabled) { background: var(--rl-overlay); color: var(--rl-text); }
.rl-busy .rl-icon { animation: rl-spin 1s linear infinite; }
@keyframes rl-spin { to { transform: rotate(360deg); } }

.rl-find { margin-bottom: 24px; gap: 10px 12px; }
.rl-search { position: relative; display: flex; align-items: center; flex: 0 1 340px; min-width: 170px; color: var(--rl-subtle); }
.rl-search .rl-icon { position: absolute; left: 12px; pointer-events: none; }
.rl-page .rl-search input { width: 100%; min-width: 0; padding: 8px 34px 8px 36px; font-weight: 400; color: var(--rl-text); }
.rl-page .rl-search-clear { position: absolute; right: 6px; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; color: var(--rl-subtle); font-size: 13px; }
.rl-page .rl-search-clear:hover { background: var(--rl-high); color: var(--rl-text); }
.rl-page input::placeholder { color: var(--rl-subtle); }
.rl-page select { cursor: pointer; }
.rl-page select option { background: var(--rl-overlay); }
.rl-dates { display: flex; align-items: center; gap: 6px; color: var(--rl-subtle); }
.rl-page .rl-dates input { font-weight: 400; color: var(--rl-text); color-scheme: dark; }
.rl-range { position: relative; }
.rl-page .rl-range-button { display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 8px 16px; border-radius: 10px; background: var(--rl-overlay); font-weight: 600; white-space: nowrap; }
.rl-page .rl-range-button:hover { background: var(--rl-high); }
.rl-range-button span { font-size: 11px; opacity: .7; }
.rl-range-panel { position: absolute; top: calc(100% + 6px); left: 0; z-index: 50; width: 380px; max-width: calc(100vw - 32px); overflow: hidden; border-radius: 12px; background: var(--rl-overlay); box-shadow: 0 16px 40px rgba(0, 0, 0, .8); }
.rl-page .rl-range-modes button { display: flex; align-items: center; gap: 14px; width: 100%; padding: 10px 16px; border-bottom: 1px solid var(--rl-high); }
.rl-page .rl-range-modes button:hover { background: var(--rl-high); }
.rl-range-modes strong { display: block; font-weight: 600; }
.rl-range-modes small { display: block; margin-top: 2px; color: var(--rl-subtle); font-size: 12px; }
.rl-range-dot { flex: none; width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--rl-subtle); }
.rl-range-modes [aria-checked="true"] .rl-range-dot { border: 5px solid var(--rl-text); }
.rl-range-presets { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 14px 16px; }
.rl-page .rl-range-presets .rl-pill { background: var(--rl-high); }
.rl-page .rl-range-presets .rl-pill.active { background: var(--rl-text); }
.rl-range-hint { margin: 0; padding: 12px 16px 8px; color: var(--rl-subtle); font-size: 12px; }
.rl-range-grid { max-height: 232px; margin: 0 8px; overflow-y: auto; border: 1px solid var(--rl-high); border-radius: 8px; }
.rl-range-row { display: grid; grid-template-columns: 52px repeat(10, 1fr); }
.rl-range-row + .rl-range-row { border-top: 1px solid var(--rl-high); }
.rl-page .rl-range-row > * { min-height: 28px; border-left: 1px solid var(--rl-high); font-size: 12px; text-align: center; }
.rl-page .rl-range-row > :first-child { border-left: 0; }
.rl-page .rl-range-row button:hover:not(:disabled) { background: var(--rl-high); }
.rl-page .rl-range-row button.none { color: var(--rl-subtle); opacity: .45; }
.rl-page .rl-range-row button.on, .rl-page .rl-range-row button.on:hover { background: var(--rl-text); color: #000; opacity: 1; }
.rl-page .rl-range-decade { color: var(--rl-subtle); font-weight: 700; }
.rl-page .rl-range-decade:disabled { cursor: default; }
.rl-range-foot { display: flex; justify-content: center; padding: 12px; }
.rl-filters { margin-bottom: 24px; gap: 10px 16px; }
.rl-page .rl-pill { min-height: 36px; padding: 6px 14px; border-radius: 999px; }
.rl-pill small { color: var(--rl-subtle); font-size: 12px; }
.rl-pill.empty { opacity: .55; }
.rl-page .rl-pill.active, .rl-page .rl-pill.active:hover { background: var(--rl-text); color: #000; opacity: 1; }
.rl-pill.active small { color: inherit; }

.rl-empty { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-radius: 10px; background: var(--rl-surface); }

.rl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 28px 24px; }
.rl-card { display: flex; flex-direction: column; min-width: 0; content-visibility: auto; contain-intrinsic-size: auto 290px; transition: transform .18s; }
.rl-card:hover { transform: translateY(-3px); }
.rl-art { position: relative; aspect-ratio: 1; margin-bottom: 12px; overflow: hidden; border-radius: 6px; background: var(--rl-overlay); }
.rl-art.rl-round { border-radius: 50%; color: var(--rl-subtle); font-size: 56px; }
.rl-page .rl-cover { display: grid; place-items: center; width: 100%; height: 100%; }
.rl-cover img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform .25s; }
.rl-card:hover .rl-cover img { transform: scale(1.03); }
.rl-page .rl-mark { position: absolute; top: 10px; right: 10px; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--rl-text); color: #000; font-size: 14px; box-shadow: 0 2px 8px rgba(0, 0, 0, .6); }
.rl-page .rl-save { border: 1px solid rgba(255, 255, 255, .6); background: rgba(0, 0, 0, .7); color: #fff; opacity: 0; transition: opacity .15s; }
.rl-card:hover .rl-save, .rl-save:focus-visible { opacity: 1; }
.rl-page .rl-save:hover { background: #000; }
.rl-page .rl-play { position: absolute; right: 10px; bottom: 10px; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; background: var(--rl-text); color: #000; font-size: 18px; opacity: 0; transform: translateY(8px); transition: opacity .2s, transform .2s; box-shadow: 0 8px 18px rgba(0, 0, 0, .5); }
.rl-play svg, .rl-edition-play svg { fill: currentColor; }
.rl-card:hover .rl-play, .rl-play:focus-visible { opacity: 1; transform: none; }
.rl-page .rl-play:hover { transform: scale(1.08); }
.rl-page .rl-hide { position: absolute; left: 10px; bottom: 10px; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: rgba(0, 0, 0, .7); color: #fff; font-size: 15px; opacity: 0; transition: opacity .2s; }
.rl-card:hover .rl-hide, .rl-hide:focus-visible { opacity: 1; }
.rl-page .rl-hide:hover { background: rgba(0, 0, 0, .9); }
.rl-page .rl-title, .rl-artists { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rl-page .rl-title { align-self: flex-start; font-size: 15px; font-weight: 700; }
.rl-artists { min-width: 0; color: var(--rl-subtle); }
.rl-page .rl-artist { color: inherit; cursor: pointer; }
.rl-title:hover, .rl-artist:hover { text-decoration: underline; }
.rl-page .rl-artist:hover { color: var(--rl-text); }
.rl-page .rl-title.rl-center { align-self: center; }
.rl-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; margin-top: 3px; }
.rl-page .rl-chip { flex: none; padding: 2px 9px; border-radius: 999px; background: var(--rl-overlay); font-size: 12px; font-weight: 600; }
.rl-page .rl-chip:hover { background: var(--rl-high); }
.rl-meta { margin-top: 5px; overflow: hidden; color: var(--rl-subtle); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.rl-dot { display: inline-block; width: 8px; height: 8px; margin-right: 7px; border-radius: 50%; }
.rl-dot-album { background: var(--rl-album, #eb6f92); }
.rl-dot-ep { background: var(--rl-ep, #6ec6d8); }
.rl-dot-single { background: var(--rl-single, #f6c177); }

.rl-day { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; margin: 0 0 14px; }
.rl-page .rl-day h2, .rl-page .rl-day button { margin: 0; font-size: 19px; line-height: 1.3; font-weight: 800; }
.rl-page .rl-day button { display: inline-flex; align-items: center; gap: 6px; }
.rl-day .rl-icon { transition: transform .15s; }
.rl-day [aria-expanded="true"] .rl-icon { transform: rotate(90deg); }
.rl-section { margin-bottom: 36px; }
.rl-section .rl-grid + .rl-rows { margin-top: 24px; }
.rl-rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 14px 24px; }
.rl-card.rl-compact { display: grid; grid-template-columns: 88px minmax(0, 1fr); column-gap: 14px; align-content: center; contain-intrinsic-size: auto 88px; }
.rl-card.rl-compact:hover { transform: none; }
.rl-compact .rl-art { grid-row: 1 / span 3; align-self: start; margin: 0; }
.rl-compact .rl-title { align-self: end; justify-self: start; }
.rl-compact .rl-line, .rl-compact .rl-meta { margin-top: 2px; }
.rl-page .rl-compact .rl-mark { top: 5px; right: 5px; width: 20px; height: 20px; font-size: 11px; }
.rl-page .rl-compact .rl-play { inset: auto 5px 5px auto; width: 32px; height: 32px; font-size: 14px; }

@keyframes rl-pulse { 50% { opacity: 0.45; } }
.rl-placeholder { animation: rl-pulse 1.6s ease-in-out infinite; }
.rl-placeholder div { border-radius: 6px; background: #1d1d22; }
.rl-placeholder div:nth-child(1) { aspect-ratio: 1; }
.rl-placeholder div:nth-child(2) { height: 13px; margin-top: 12px; }
.rl-placeholder div:nth-child(3) { width: 60%; height: 11px; margin-top: 8px; }

.rl-menu { --rl-text: #fff; position: fixed; z-index: 1000; padding: 6px; overflow-y: auto; border-radius: 10px; background: #2c2c32; color: #fff; font-size: 14px; line-height: 1.35; box-shadow: 0 12px 32px rgba(0, 0, 0, .8); }
.rl-edition { display: flex; align-items: center; gap: 10px; padding-right: 8px; border-radius: 7px; }
.rl-edition.current { background: rgba(255, 255, 255, .08); }
.rl-edition:hover { background: rgba(255, 255, 255, .14); }
.rl-menu .rl-edition-open { flex: 1; min-width: 0; padding: 8px 10px; }
.rl-edition-open b, .rl-edition-open span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rl-edition-open span { color: #b5b5bb; font-size: 12px; }
.rl-menu .rl-edition-play { display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 50%; color: #b5b5bb; }
.rl-menu .rl-edition-play:hover { background: #fff; color: #000; }
@media (prefers-reduced-motion: reduce) { .rl-card, .rl-cover img, .rl-play, .rl-placeholder { animation: none !important; transition: none !important; transform: none !important; } }
`;
