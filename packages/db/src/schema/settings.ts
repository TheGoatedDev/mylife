import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type AwakeHours = Record<Weekday, { start: string; end: string }>;

// One row per user; created with defaults on first read.
export const settings = pgTable("settings", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	timezone: text("timezone").notNull(),
	awakeHours: jsonb("awake_hours").$type<AwakeHours>().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
