import { type APIRequestContext, expect, type Page } from "@playwright/test";

const START_HOUR = 7; // default awake hours 07:00-23:00
const HOUR_PX = 44;

type Kind = "body" | "mind" | "care";

/** Creates a block type through the API (idempotent per name) and returns its id. */
export async function ensureType(request: APIRequestContext, name: string, kind: Kind, defaultDurationMin: number) {
	const res = await request.post("/v1/block-types", {
		data: { name, kind, defaultDurationMin, notify: true, notifyLeadMin: 5 },
	});
	if (res.status() === 201) return (await res.json()).id as string;
	const list = await (await request.get("/v1/block-types")).json();
	return list.data.find((t: { name: string }) => t.name === name).id as string;
}

/** Screen point inside a day column at a time ("09:30"), a few px into the slot. */
export async function gridPoint(page: Page, day: string, time: string) {
	const box = await page.getByRole("region", { name: day }).boundingBox();
	if (!box) throw new Error(`no column ${day}`);
	const [h = 0, m = 0] = time.split(":").map(Number);
	return { x: box.x + box.width / 2, y: box.y + (h + m / 60 - START_HOUR) * HOUR_PX + 3 };
}

export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await page.mouse.up();
}

export async function choosePlaceType(page: Page, name: string) {
	await page.getByRole("combobox", { name: "Drag on the grid to place" }).click();
	await page.getByRole("option", { name }).click();
	await expect(page.getByRole("combobox", { name: "Drag on the grid to place" })).toHaveText(name);
}

/** Block button by its accessible name prefix, e.g. "Workout, Mon 4 17:30 to 18:30". */
export const block = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}\\.`) });
