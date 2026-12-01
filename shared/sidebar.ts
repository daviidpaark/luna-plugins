/** One of the icons TIDAL loads with its page, or `fallback` if a TIDAL update drops it. */
export type SidebarIcon = { symbol: string; fallback: string };

const ORDER = "data-luna-order";

const drawIcon = ({ symbol, fallback }: SidebarIcon, className: string) => {
	// TIDAL's class fills shapes, which would turn an outline icon solid
	if (document.getElementById(symbol) === null) return fallback.replace("<svg", `<svg class="${className}" style="fill:none"`);
	return `<svg class="${className}" viewBox="0 0 24 24"><use href="#${symbol}"></use></svg>`;
};

type Entry = { mark: string; order: number; name: string; icon: SidebarIcon; onClick: () => void };

/** Clones TIDAL's own Albums entry, so the new one follows its styling. Entries sit below it by `order`, whichever plugin loads first. */
export const addSidebarEntry = (albumsLink: HTMLElement, { mark, order, name, icon, onClick }: Entry) => {
	const row = albumsLink.closest("li") ?? albumsLink;
	if (row.parentElement === null || row.parentElement.querySelector(`[${mark}]`) !== null) return;

	const entry = row.cloneNode(true) as HTMLElement;
	entry.setAttribute(mark, "");
	entry.setAttribute(ORDER, String(order));
	for (const element of [entry, ...entry.querySelectorAll("*")]) {
		for (const name of ["data-test", "href", "id", "aria-current", "aria-label", "data-selected"]) element.removeAttribute(name);
	}

	const svg = entry.querySelector("svg");
	if (svg !== null) svg.outerHTML = drawIcon(icon, svg.getAttribute("class") ?? "");
	const walker = document.createTreeWalker(entry, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(), labelled = false; node !== null; node = walker.nextNode()) {
		if (!node.textContent?.trim()) continue;
		node.textContent = labelled ? "" : name;
		labelled = true;
	}

	entry.style.cursor = "pointer";
	entry.addEventListener(
		"click",
		(event) => {
			event.preventDefault();
			event.stopPropagation();
			onClick();
		},
		true,
	);
	let above: Element = row;
	for (let next = row.nextElementSibling; next !== null && Number(next.getAttribute(ORDER) ?? Infinity) < order; next = next.nextElementSibling) above = next;
	above.after(entry);
};

export const removeSidebarEntries = (mark: string) => {
	for (const entry of document.querySelectorAll(`[${mark}]`)) entry.remove();
};
