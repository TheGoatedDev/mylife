import { z } from "zod";

/** "rest": replan every future unpinned planner block. "clashes": move only those over busy time or events. */
export const planModeSchema = z.enum(["rest", "clashes"]).meta({ id: "PlanMode" });
export type PlanMode = z.infer<typeof planModeSchema>;

/** The Monday ("YYYY-MM-DD", owner's calendar) of the week to plan. */
export const planRequestSchema = z
	.object({ week: z.iso.date(), mode: planModeSchema.default("rest") })
	.meta({ id: "PlanRequest" });
export type PlanRequest = z.infer<typeof planRequestSchema>;

export const planSchema = z
	.object({
		week: z.iso.date(),
		mode: planModeSchema,
		/** Identifies this exact proposal; accept refuses with 409 if the plan would now come out different. */
		planHash: z.string(),
		proposed: z.array(
			z.object({ blockTypeId: z.string(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), stacked: z.boolean() }),
		),
		/** Future solver blocks the plan replaces. */
		removed: z.array(z.string()),
		/** Planned fasts from fast rules; they count as done unless the owner edits them. */
		proposedFasts: z.array(
			z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), goalMin: z.number().int() }),
		),
		/** Future planned fasts (not started, not edited) the plan replaces. */
		removedFasts: z.array(z.string()),
		unfit: z.array(z.object({ ruleId: z.string(), blockTypeId: z.string(), missing: z.number(), message: z.string() })),
	})
	.meta({ id: "Plan" });
export type Plan = z.infer<typeof planSchema>;

export const planAcceptSchema = planRequestSchema.extend({ planHash: z.string().min(1) }).meta({ id: "PlanAccept" });

export const planResultSchema = z
	.object({ placed: z.number().int(), removed: z.number().int(), fasts: z.number().int() })
	.meta({ id: "PlanResult" });

/** A future block over busy time or an event. `fixable`: a planner block "Fix clashes" can move. */
export const clashSchema = z
	.object({
		blockId: z.string(),
		fixable: z.boolean(),
		with: z.object({ kind: z.enum(["event", "busy"]), title: z.string().optional() }),
	})
	.meta({ id: "Clash" });
export type Clash = z.infer<typeof clashSchema>;
