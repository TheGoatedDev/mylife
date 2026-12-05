import { z } from "zod";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const span = z.object({ start: time, end: time });

export const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export const settingsSchema = z
	.object({
		timezone: z.string().min(1),
		awakeHours: z.object({
			mon: span,
			tue: span,
			wed: span,
			thu: span,
			fri: span,
			sat: span,
			sun: span,
		}),
	})
	.meta({ id: "Settings" });
export type Settings = z.infer<typeof settingsSchema>;
