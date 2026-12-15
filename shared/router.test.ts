import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { findRouter, resetRouterCache } from "./router";

const fn = () => {};
const routerV7 = { navigate: fn, subscribe: fn, revalidate: fn, state: {}, routes: [], manifest: {} };

const page = (fiber: object) => ({ querySelectorAll: () => [{ __reactContainer$abc: fiber }] }) as unknown as ParentNode;

beforeEach(resetRouterCache);

test("finds a router without branches", () => {
	const root = page({ child: { sibling: { memoizedProps: { router: routerV7 } } } });
	assert.equal(findRouter(root), routerV7);
});

test("skips props that only look like a router", () => {
	const root = page({ memoizedProps: { router: { navigate: fn } }, child: { memoizedProps: { router: routerV7 } } });
	assert.equal(findRouter(root), routerV7);
});

test("returns undefined before TIDAL renders, then finds it once it does", () => {
	assert.equal(findRouter(page({})), undefined);
	assert.equal(findRouter(page({ memoizedProps: { router: routerV7 } })), routerV7);
});
