import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/** The owner's subscribable feed. Only a SHA-256 of the secret token is stored; the URL is shown once. */
export const calendarOut = pgTable("calendar_out", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	tokenHash: text("token_hash").notNull().unique(),
	createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
