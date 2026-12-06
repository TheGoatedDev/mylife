import type { Block, BlockType } from "@mylife/api-client";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { columnLayout, WeekGrid } from "./week-grid";

const type: BlockType = {
	id: "t",
	name: "Workout",
	kind: "body",
	defaultDurationMin: 60,
	notify: true,
	notifyLeadMin: 5,
	eating: false,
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
	doneAt: null,
	kcal: null,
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
				events={[]}
				warned={new Set()}
				types={new Map([["t", type]])}
				placeType={type}
				onCreate={() => {}}
				onChange={() => {}}
				onOpen={() => {}}
				onOpenEvent={() => {}}
			/>,
		);
		const pending = screen.getByRole("button", { name: /^Workout 09:00–10:00/ }) as HTMLButtonElement;
		expect(pending.disabled).toBe(true);
		expect(pending.getAttribute("aria-label")).toMatch(/saving/);
		expect((screen.getByRole("button", { name: /^Workout 12:00–13:00/ }) as HTMLButtonElement).disabled).toBe(false);
	});
});

describe("WeekGrid events", () => {
	it("opens an event on click and never starts drawing a block from it", () => {
		const onOpenEvent = vi.fn();
		const onCreate = vi.fn();
		render(
			<WeekGrid
				days={Array.from({ length: 7 }, (_, i) => new Date(2027, 3, 12 + i))}
				today={new Date(2027, 3, 12)}
				grid={{ startHour: 7, endHour: 23, hourPx: 44 }}
				blocks={[]}
				busy={[]}
				events={[
					{
						id: "e1",
						title: "Dentist",
						remind: true,
						startsAt: new Date(2027, 3, 13, 14).toISOString(),
						endsAt: new Date(2027, 3, 13, 15).toISOString(),
					},
				]}
				warned={new Set()}
				types={new Map([["t", type]])}
				placeType={type}
				onCreate={onCreate}
				onChange={() => {}}
				onOpen={() => {}}
				onOpenEvent={onOpenEvent}
			/>,
		);
		const ev = screen.getByRole("button", { name: /^Dentist 14:00–15:00, Tue 13, event/ });
		fireEvent.pointerDown(ev, { button: 0 });
		fireEvent.pointerUp(ev);
		fireEvent.click(ev);
		expect(onCreate).not.toHaveBeenCalled();
		expect(onOpenEvent).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }), ev);
	});
});

describe("columnLayout", () => {
	const box = (key: string, top: number, bottom: number) => ({ key, top, height: bottom - top });
	it("puts overlapping items side by side and leaves lone items full width", () => {
		const out = columnLayout([box("pad", 0, 44), box("work", 0, 176), box("meet", 88, 132), box("gym", 200, 244)]);
		expect(out.get("work")).toEqual({ col: 0, cols: 2 });
		expect(out.get("pad")).toEqual({ col: 1, cols: 2 });
		// The meeting reuses the pad's column once the pad has ended.
		expect(out.get("meet")).toEqual({ col: 1, cols: 2 });
		expect(out.get("gym")).toEqual({ col: 0, cols: 1 });
	});
	it("opens a third column when three items run at once", () => {
		const out = columnLayout([box("a", 0, 100), box("b", 10, 100), box("c", 20, 100)]);
		expect([...out.values()]).toEqual([
			{ col: 0, cols: 3 },
			{ col: 1, cols: 3 },
			{ col: 2, cols: 3 },
		]);
	});
});

describe("WeekGrid fasts", () => {
	it("draws a faint planned strip and a solid actual strip, named for screen readers", () => {
		const { container } = render(
			<WeekGrid
				days={Array.from({ length: 7 }, (_, i) => new Date(2027, 3, 12 + i))}
				today={new Date(2027, 3, 13, 10)}
				grid={{ startHour: 7, endHour: 23, hourPx: 44 }}
				blocks={[]}
				busy={[]}
				events={[]}
				warned={new Set()}
				fasts={[
					{
						id: "f",
						planned: { start: new Date(2027, 3, 12, 20), end: new Date(2027, 3, 13, 12) },
						actual: { start: new Date(2027, 3, 12, 20), end: new Date(2027, 3, 13, 10) },
					},
				]}
				types={new Map()}
				onCreate={() => {}}
				onChange={() => {}}
				onOpen={() => {}}
				onOpenEvent={() => {}}
			/>,
		);
		// The overnight fast shows on both days it touches.
		expect(container.querySelectorAll("[data-fast=planned]")).toHaveLength(2);
		expect(container.querySelectorAll("[data-fast=actual]")).toHaveLength(2);
		expect(screen.getAllByText("Fast so far Mon 20:00–Tue 10:00")).toHaveLength(2);
	});
});
