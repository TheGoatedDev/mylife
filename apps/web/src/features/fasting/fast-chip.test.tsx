import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const mutateAsync = vi.fn(() => Promise.resolve());
let fasts: object[] = [];
vi.mock("@mylife/api-client", () => ({
	useListFastsSuspense: () => ({ data: { data: fasts } }),
	useUpdateFast: () => ({ mutateAsync }),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/fasting">{children}</a>,
}));

const { FastChip } = await import("./fast-chip");
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

describe("FastChip", () => {
	it("shows nothing when no fast runs", () => {
		fasts = [{ id: "a", startsAt: hoursAgo(20), endsAt: hoursAgo(4), goalMin: 960, source: "manual" }];
		const { container } = render(<FastChip />);
		expect(container.textContent).toBe("");
	});

	it("shows elapsed vs goal for a running planned fast and breaks it now", () => {
		fasts = [{ id: "p", startsAt: hoursAgo(14), endsAt: hoursAgo(-2), goalMin: 960, source: "solver" }];
		render(<FastChip />);
		expect(screen.getByRole("status").textContent).toMatch(/Fasting 14 h \/ 16 h/);
		fireEvent.click(screen.getByRole("button", { name: "Broke fast" }));
		expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ path: { id: "p" } }));
	});
});
