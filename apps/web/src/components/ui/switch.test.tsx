import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Switch } from "./switch";

// Radix marks state with data-state; styles keyed on Base UI's data-checked never apply (transparent track).
describe("Switch", () => {
	it("styles its track from the state Radix sets", () => {
		render(<Switch aria-label="On" checked onCheckedChange={() => {}} />);
		const track = screen.getByRole("switch", { name: "On" });
		expect(track.dataset.state).toBe("checked");
		expect(track.className).toContain("data-[state=checked]:bg-primary");
		expect(track.className).toContain("data-[state=unchecked]:bg-input");
	});
});
