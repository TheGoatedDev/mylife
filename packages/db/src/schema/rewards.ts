import { createId } from "@paralleldrive/cuid2";
import { doublePrecision, index, integer, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";

/** A takeaway on the reward menu; its price is `kcal` × the owner's multiplier. */
export const rewards = pgTable(
	"rewards",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		kcal: integer("kcal").notNull(),
		/** Menu page the kcal came from. */
		url: text("url"),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index("rewards_user").on(t.userId)],
);

export const emailStatus = pgEnum("email_status", ["sent", "failed", "off"]);

/** A redeemed reward; name and price are copied so editing the menu never rewrites history. */
export const redemptions = pgTable(
	"redemptions",
	{
		id: text("id").primaryKey().$defaultFn(createId),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		price: integer("price").notNull(),
		/** The redeem email: sent, failed (redeem still counts), or off (no Resend key). */
		emailStatus: emailStatus("email_status").notNull().default("off"),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index("redemptions_user_created").on(t.userId, t.createdAt)],
);

/** One row per user, created on first write. */
export const rewardSettings = pgTable("reward_settings", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	multiplier: doublePrecision("multiplier").notNull().default(1),
	/** Always cc'd on the redeem email. */
	cc: text("cc").array().notNull().default([]),
});
