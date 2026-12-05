import { describe, expect, it } from "vitest";
import { blockInputSchema, blockRangeSchema } from "./blocks.schema";

const at = (hm: string) => `2026-12-07T${hm}:00.000Z`;
const ok = (startsAt: string, endsAt: string) =>
	blockInputSchema.safeParse({ blockTypeId: "t", startsAt, endsAt }).success;

describe("blockInputSchema", () => {
	it("accepts 15-minute aligned blocks", () => expect(ok(at("09:00"), at("10:15"))).toBe(true));
	it("rejects times off the 15-minute grid", () => expect(ok(at("09:05"), at("10:00"))).toBe(false));
	it("rejects end at or before start", () => {
		expect(ok(at("10:00"), at("10:00"))).toBe(false);
		expect(ok(at("10:00"), at("09:00"))).toBe(false);
	});
	it("rejects blocks over 24 hours", () => expect(ok(at("09:00"), "2026-12-08T09:15:00.000Z")).toBe(false));
});

describe("blockRangeSchema", () => {
	it("rejects ranges over 42 days", () =>
		expect(blockRangeSchema.safeParse({ from: at("00:00"), to: "2027-02-01T00:00:00.000Z" }).success).toBe(false));
});
