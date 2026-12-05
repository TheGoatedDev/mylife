import { z } from "zod";

/** The Monday ("YYYY-MM-DD", owner's calendar) of the week to plan. */
export const planRequestSchema = z.object({ week: z.iso.date() }).meta({ id: "PlanRequest" });
export type PlanRequest = z.infer<typeof planRequestSchema>;

export const planSchema = z
	.object({
		week: z.iso.date(),
		/** Identifies this exact proposal; accept refuses with 409 if the plan would now come out different. */
		planHash: z.string(),
		proposed: z.array(
			z.object({ blockTypeId: z.string(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), stacked: z.boolean() }),
		),
		/** Future solver blocks the plan replaces. */
		removed: z.array(z.string()),
		unfit: z.array(z.object({ ruleId: z.string(), blockTypeId: z.string(), missing: z.number(), message: z.string() })),
	})
	.meta({ id: "Plan" });
export type Plan = z.infer<typeof planSchema>;

export const planAcceptSchema = planRequestSchema.extend({ planHash: z.string().min(1) }).meta({ id: "PlanAccept" });

export const planResultSchema = z
	.object({ placed: z.number().int(), removed: z.number().int() })
	.meta({ id: "PlanResult" });
