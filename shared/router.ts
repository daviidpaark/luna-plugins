import type { DataRouter } from "@luna/lib";

export type Router = Pick<DataRouter, "navigate" | "subscribe" | "state">;
type Fiber = { memoizedProps?: { router?: Partial<Router> & { revalidate?: unknown } }; child?: Fiber | null; sibling?: Fiber | null };

const MAX_FIBERS = 10000;
let cached: Router | undefined;

/** TIDAL's React Router, found in its `RouterProvider` props. Unlike Luna's `getRouter` it doesn't need `branches`, which newer React Router versions dropped */
export const findRouter = (root: ParentNode = document): Router | undefined => {
	if (cached !== undefined) return cached;
	for (const element of root.querySelectorAll("body > *, body > * > *")) {
		const containerKey = Object.keys(element).find((key) => key.startsWith("__reactContainer$"));
		if (containerKey === undefined) continue;
		const stack = [(element as unknown as Record<string, Fiber>)[containerKey]];
		for (let visited = 0; stack.length !== 0 && visited < MAX_FIBERS; visited++) {
			const fiber = stack.pop()!;
			const candidate = fiber.memoizedProps?.router;
			if (typeof candidate?.navigate === "function" && typeof candidate.subscribe === "function" && typeof candidate.revalidate === "function") {
				return (cached = candidate as Router);
			}
			if (fiber.sibling) stack.push(fiber.sibling);
			if (fiber.child) stack.push(fiber.child);
		}
	}
};

export const resetRouterCache = () => void (cached = undefined);
