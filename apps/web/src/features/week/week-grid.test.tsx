import type { Block, BlockType } from "@mylife/api-client";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { byStartThenLongest, stackLayout, WeekGrid } from "./week-grid";

const type: BlockType = {
	id: "t",
	name: "Workout",
	kind: "body",
	defaultDurationMin: 60,
	notify: true,
	notifyLeadMin: 5,
	createdAt: "",
	updatedAt: "",
};
const block = (id: string, h: number): Block => ({
	id,
	blockTypeId: "t",
	startsAt: new Date(2027, 3, 13, h).toISOString(),
	endsAt: new Date(2027, 3, 13, h + 1).toISOString(),
	pinned: true,
	source: "manual",
});

describe("WeekGrid", () => {
	it("doesn't let a block still being saved be edited (its id isn't real yet)", () => {
		render(
			<WeekGrid
				days={Array.from({ length: 7 }, (_, i) => new Date(2027, 3, 12 + i))}
				today={new Date(2027, 3, 12)}
				grid={{ startHour: 7, endHour: 23, hourPx: 44 }}
				blocks={[block("tmp-123", 9), block("real", 12)]}
				busy={[]}
				warned={new Set()}
				types={new Map([["t", type]])}
				placeType={type}
				onCreate={() => {}}
				onChange={() => {}}
				onOpen={() => {}}
			/>,
		);
		const pending = screen.getByRole("button", { name: /^Workout 09:00–10:00/ }) as HTMLButtonElement;
		expect(pending.disabled).toBe(true);
		expect(pending.getAttribute("aria-label")).toMatch(/saving/);
		expect((screen.getByRole("button", { name: /^Workout 12:00–13:00/ }) as HTMLButtonElement).disabled).toBe(false);
	});
});

describe("stackLayout", () => {
	const s = (from: number, to: number) => ({ start: new Date(2027, 0, 4, from), end: new Date(2027, 0, 4, to) });
	it("puts the longer block underneath when two start together, whatever order they arrive in", () => {
		const pad = s(8, 9);
		const work = s(8, 12);
		const sorted = [pad, work].sort(byStartThenLongest);
		expect(sorted).toEqual([work, pad]);
		expect(stackLayout(sorted)).toEqual(["under", "stack"]);
	});
});
