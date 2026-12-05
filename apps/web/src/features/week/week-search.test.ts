import { describe, expect, it } from "vitest";
import { weekSearchSchema } from "./week-search";

describe("weekSearchSchema", () => {
	it("keeps a valid ISO date", () => {
		expect(weekSearchSchema.parse({ week: "2026-12-07" })).toEqual({ week: "2026-12-07" });
	});
	it("drops an invalid week instead of throwing", () => {
		expect(weekSearchSchema.parse({ week: "not-a-date" })).toEqual({ week: undefined });
	});
});
