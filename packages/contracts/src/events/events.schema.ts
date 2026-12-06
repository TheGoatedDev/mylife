import { z } from "zod";
import { blockSpanIssue, slotTime } from "../blocks/blocks.schema";

export const EVENT_TITLE_MAX = 80;
export const EVENT_REMIND_LEAD_MIN = 10;

const title = z.string().trim().min(1, "Give the event a title").max(EVENT_TITLE_MAX);

export const eventInputSchema = z
	.object({ title, startsAt: slotTime, endsAt: slotTime, remind: z.boolean().default(true) })
	.superRefine((e, ctx) => {
		const issue = blockSpanIssue(e.startsAt, e.endsAt)?.replace("A block", "An event");
		if (issue) ctx.addIssue({ code: "custom", path: ["endsAt"], message: issue });
	})
	.meta({ id: "EventInput" });
export type EventInput = z.input<typeof eventInputSchema>;

export const eventPatchSchema = z
	.object({ title, startsAt: slotTime, endsAt: slotTime, remind: z.boolean() })
	.partial()
	.meta({ id: "EventPatch" });
export type EventPatch = z.infer<typeof eventPatchSchema>;

export const eventSchema = z
	.object({
		id: z.string(),
		title: z.string(),
		startsAt: z.iso.datetime(),
		endsAt: z.iso.datetime(),
		remind: z.boolean(),
	})
	.meta({ id: "Event" });
export type Event = z.infer<typeof eventSchema>;
