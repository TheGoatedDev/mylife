import { z } from "zod";

export const MAX_CALENDAR_FEEDS = 10;

const url = z.url({ protocol: /^https?$/, error: "Paste the full https:// link" }).max(2048);
const name = z.string().trim().min(1, "Give the calendar a name").max(40);

export const calendarFeedInputSchema = z.object({ name, url }).meta({ id: "CalendarFeedInput" });
export type CalendarFeedInput = z.infer<typeof calendarFeedInputSchema>;

export const calendarFeedPatchSchema = z.object({ name, url }).partial().meta({ id: "CalendarFeedPatch" });
export type CalendarFeedPatch = z.infer<typeof calendarFeedPatchSchema>;

export const calendarFeedSchema = z
	.object({
		id: z.string(),
		name: z.string(),
		/** Host plus the last characters of the link; the full secret URL is never returned. */
		urlHint: z.string(),
		lastFetchedAt: z.iso.datetime().optional(),
		lastSuccessAt: z.iso.datetime().optional(),
		lastStatus: z.enum(["ok", "error"]).optional(),
		lastError: z.string().optional(),
		eventCount: z.number().int(),
	})
	.meta({ id: "CalendarFeed" });
export type CalendarFeed = z.infer<typeof calendarFeedSchema>;

export const busyEventSchema = z
	.object({
		id: z.string(),
		startsAt: z.iso.datetime(),
		endsAt: z.iso.datetime(),
		allDay: z.boolean(),
		/** The event's title when its calendar shares titles. */
		title: z.string().optional(),
	})
	.meta({ id: "BusyEvent" });
export type BusyEvent = z.infer<typeof busyEventSchema>;
