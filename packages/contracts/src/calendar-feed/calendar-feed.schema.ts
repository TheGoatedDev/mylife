import { z } from "zod";

export const calendarFeedInputSchema = z
	.object({ url: z.url({ protocol: /^https?$/, error: "Paste the full https:// share link" }).max(2048) })
	.meta({ id: "CalendarFeedInput" });
export type CalendarFeedInput = z.infer<typeof calendarFeedInputSchema>;

export const calendarFeedSchema = z
	.object({
		configured: z.boolean(),
		/** Host plus the last characters of the link; the full secret URL is never returned. */
		urlHint: z.string().optional(),
		lastFetchedAt: z.iso.datetime().optional(),
		lastSuccessAt: z.iso.datetime().optional(),
		lastStatus: z.enum(["ok", "error"]).optional(),
		lastError: z.string().optional(),
		eventCount: z.number().int().optional(),
	})
	.meta({ id: "CalendarFeed" });
export type CalendarFeed = z.infer<typeof calendarFeedSchema>;

export const busyEventSchema = z
	.object({ id: z.string(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), allDay: z.boolean() })
	.meta({ id: "BusyEvent" });
export type BusyEvent = z.infer<typeof busyEventSchema>;
