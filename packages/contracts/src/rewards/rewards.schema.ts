import { z } from "zod";

export const MAX_REWARD_KCAL = 10_000;
export const MAX_REWARD_CC = 10;

const menuUrl = z
	.url({ protocol: /^https?$/, message: "Use a web link (https://…)" })
	.max(2000, "That link is too long");

/** A takeaway on the menu: the meal's kcal and, optionally, where that number came from. */
export const rewardInputSchema = z
	.object({
		name: z.string().trim().min(1, "Give it a name").max(60, "60 characters at most"),
		kcal: z.number().int().min(1, "At least 1 kcal").max(MAX_REWARD_KCAL, `${MAX_REWARD_KCAL} kcal at most`),
		url: menuUrl.nullable().optional(),
	})
	.meta({ id: "RewardInput" });
export type RewardInput = z.infer<typeof rewardInputSchema>;

export const rewardPatchSchema = rewardInputSchema.partial().meta({ id: "RewardPatch" });
export type RewardPatch = z.infer<typeof rewardPatchSchema>;

export const rewardSchema = z
	.object({
		id: z.string(),
		name: z.string(),
		kcal: z.number().int(),
		url: z.string().nullable(),
		/** What redeeming costs: kcal × multiplier, rounded. */
		price: z.number().int(),
		createdAt: z.iso.datetime(),
	})
	.meta({ id: "Reward" });
export type Reward = z.infer<typeof rewardSchema>;

export const redemptionSchema = z
	.object({
		id: z.string(),
		name: z.string(),
		price: z.number().int(),
		/** The redeem email: sent, failed (the redeem still counts), or off (email isn't set up). */
		emailStatus: z.enum(["sent", "failed", "off"]),
		createdAt: z.iso.datetime(),
	})
	.meta({ id: "Redemption" });
export type Redemption = z.infer<typeof redemptionSchema>;

export const rewardSettingsSchema = z
	.object({
		/** Price = meal kcal × multiplier. */
		multiplier: z.number().min(0.1, "At least 0.1").max(5, "5 at most"),
		/** Always cc'd on the redeem email. */
		cc: z
			.array(z.email("Check the email address"))
			.max(MAX_REWARD_CC, `${MAX_REWARD_CC} addresses at most`)
			.refine((a) => new Set(a).size === a.length, "That address is already on the list"),
	})
	.meta({ id: "RewardSettings" });
export type RewardSettings = z.infer<typeof rewardSettingsSchema>;

export const kcalBalanceSchema = z
	.object({ earned: z.number().int(), spent: z.number().int(), balance: z.number().int() })
	.meta({ id: "KcalBalance" });
export type KcalBalance = z.infer<typeof kcalBalanceSchema>;

export const priceOf = (kcal: number, multiplier: number) => Math.round(kcal * multiplier);

export const menuLookupInputSchema = z.object({ url: menuUrl }).meta({ id: "MenuLookupInput" });
export const menuLookupSchema = z
	.object({ kcal: z.number().int().nullable() })
	.meta({ id: "MenuLookup", description: "kcal found on the page, or null when none was found" });
