import { z } from "zod";
import { weekdays } from "../settings/settings.schema";

const typeId = z.string().min(1, "Pick a block type");
const minutes = (max: number) => z.number().int().min(0).max(max).multipleOf(15, "Use steps of 15 minutes");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

/** Busy time from Proton, usable on either side of an overlap allowance. */
export const BUSY = "busy";

const pairDiffers = (r: { a: string; b: string }) => r.a !== r.b;

/** Rule params per type. */
export const ruleParamsSchema = z
	.discriminatedUnion("type", [
		// Placing `blockTypeId` adds `followerTypeId` right after it (after `gapMin`).
		z
			.object({ type: z.literal("follows"), blockTypeId: typeId, followerTypeId: typeId, gapMin: minutes(240) })
			.meta({ id: "FollowsRule" }),
		// Placing `blockTypeId` adds `precederTypeId` right before it (`gapMin` earlier).
		z
			.object({ type: z.literal("precedes"), blockTypeId: typeId, precederTypeId: typeId, gapMin: minutes(240) })
			.meta({ id: "PrecedesRule" }),
		// Blocks of `a` and `b` keep at least `minGapMin` apart (either order).
		z
			.object({ type: z.literal("gap"), a: typeId, b: typeId, minGapMin: minutes(720).min(15, "At least 15 minutes") })
			.meta({ id: "GapRule" }),
		// Blocks of `blockTypeId` sit inside start-end on `days`; only hard windows are warnings when placing by hand.
		z
			.object({
				type: z.literal("window"),
				blockTypeId: typeId,
				days: z.array(z.enum(weekdays)).min(1, "Pick at least one day"),
				start: time,
				end: time,
				hard: z.boolean(),
			})
			.refine((w) => w.end > w.start, { path: ["end"], message: "End must be after start" })
			.meta({ id: "WindowRule" }),
		// A goal for "Plan week": `amount` blocks or minutes of `blockTypeId` per week or per day. Priority 1 fills first.
		z
			.object({
				type: z.literal("quota"),
				blockTypeId: typeId,
				amount: z.number().int().min(1, "At least 1").max(10_080),
				unit: z.enum(["blocks", "minutes"]),
				period: z.enum(["week", "day"]),
				priority: z.number().int().min(1).max(99),
				/** Per-day goals only count these days (Lunch on weekdays). All days when absent. */
				days: z.array(z.enum(weekdays)).min(1).optional(),
			})
			.meta({ id: "QuotaRule" }),
		// A frame like Work: "Plan week" puts one `blockTypeId` block over start-end on `days`. Other blocks stay out
		// unless they may overlap it; blocks of `cutBy` types (Lunch) go inside and split it into segments.
		z
			.object({
				type: z.literal("container"),
				blockTypeId: typeId,
				days: z.array(z.enum(weekdays)).min(1, "Pick at least one day"),
				start: time,
				end: time,
				cutBy: z.array(typeId).max(10),
			})
			.refine((c) => c.end > c.start, { path: ["end"], message: "End must be after start" })
			.meta({ id: "ContainerRule" }),
		// Fills every `containerTypeId` segment with `lengthMin` blocks of `blockTypeId`, `gapMin`-`gapMaxMin` apart
		// (longer gaps only where lunch or busy time forces them), up to `capMinPerDay`.
		z
			.object({
				type: z.literal("repeat-inside"),
				blockTypeId: typeId,
				containerTypeId: typeId,
				lengthMin: minutes(240).min(15, "At least 15 minutes"),
				gapMin: minutes(240),
				gapMaxMin: minutes(480),
				capMinPerDay: minutes(1440).min(15).optional(),
			})
			.refine((r) => r.gapMaxMin >= r.gapMin, {
				path: ["gapMaxMin"],
				message: "Longest gap can't be shorter than the shortest",
			})
			.refine((r) => r.blockTypeId !== r.containerTypeId, {
				path: ["containerTypeId"],
				message: "Pick a different block type",
			})
			.meta({ id: "RepeatInsideRule" }),
		// "Plan week" puts a `hours`-long fast from `startBy` on `days` (later if a kept eating block is in the way),
		// and keeps blocks of eating types out of it. Other blocks overlap a fast freely.
		z
			.object({
				type: z.literal("fast"),
				hours: z.number().int().min(12, "At least 12 hours").max(72, "72 hours at most"),
				days: z.array(z.enum(weekdays)).min(1, "Pick at least one day"),
				startBy: time,
			})
			.meta({ id: "FastRule" }),
		// Blocks of `a` and `b` (or busy time) may overlap. Any other overlap is a warning.
		// With `full`, only when the `a` block sits entirely inside the `b` block (Bike within Project work, not half over it).
		z
			.object({
				type: z.literal("overlap-allow"),
				a: z.string().min(1),
				b: z.string().min(1),
				full: z.boolean().optional(),
			})
			.refine(pairDiffers, { path: ["b"], message: "Pick two different types" })
			.meta({ id: "OverlapAllowRule" }),
	])
	.meta({ id: "RuleParams" });
export type RuleParams = z.infer<typeof ruleParamsSchema>;
export type RuleType = RuleParams["type"];

export const ruleSchema = z.object({ id: z.string(), params: ruleParamsSchema }).meta({ id: "Rule" });
export type Rule = z.infer<typeof ruleSchema>;

export const ruleViolationSchema = z
	.object({
		/** Absent for overlaps: they break no rule, they lack an allowance. */
		ruleId: z.string().optional(),
		ruleType: z.enum(["gap", "window", "overlap"]),
		blockIds: z.array(z.string()),
		message: z.string(),
	})
	.meta({ id: "RuleViolation" });
export type RuleViolation = z.infer<typeof ruleViolationSchema>;
