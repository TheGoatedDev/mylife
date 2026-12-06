import {
	type KcalBalance,
	priceOf,
	type Redemption,
	type Reward,
	type RewardInput,
	type RewardPatch,
	type RewardSettings,
} from "@mylife/contracts";
import { blocks, type Db, redemptions, rewardSettings, rewards } from "@mylife/db";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";

type Row = typeof rewards.$inferSelect;
const toApi = (r: Row, multiplier: number): Reward => ({
	id: r.id,
	name: r.name,
	kcal: r.kcal,
	url: r.url,
	price: priceOf(r.kcal, multiplier),
	createdAt: r.createdAt.toISOString(),
});
const owned = (userId: string, id: string) => and(eq(rewards.userId, userId), eq(rewards.id, id));

export async function getSettings(db: Db, userId: string): Promise<RewardSettings> {
	const [row] = await db.select().from(rewardSettings).where(eq(rewardSettings.userId, userId));
	return { multiplier: row?.multiplier ?? 1, cc: row?.cc ?? [] };
}
const getMultiplier = async (db: Db, userId: string) => (await getSettings(db, userId)).multiplier;

export async function putSettings(db: Db, userId: string, s: RewardSettings) {
	await db
		.insert(rewardSettings)
		.values({ userId, ...s })
		.onConflictDoUpdate({ target: rewardSettings.userId, set: s });
}

/** kcal earned by done blocks minus kcal spent on redemptions. Reads the blocks table directly to avoid a module cycle. */
export async function balanceOf(db: Db, userId: string): Promise<KcalBalance> {
	const [earned] = await db
		.select({ n: sql<number>`coalesce(sum(${blocks.kcal}), 0)::int` })
		.from(blocks)
		.where(and(eq(blocks.userId, userId), isNotNull(blocks.doneAt)));
	const [spent] = await db
		.select({ n: sql<number>`coalesce(sum(${redemptions.price}), 0)::int` })
		.from(redemptions)
		.where(eq(redemptions.userId, userId));
	const e = Number(earned?.n ?? 0);
	const s = Number(spent?.n ?? 0);
	return { earned: e, spent: s, balance: e - s };
}

export async function listRewards(db: Db, userId: string) {
	const [rows, multiplier] = await Promise.all([
		db.select().from(rewards).where(eq(rewards.userId, userId)).orderBy(asc(rewards.kcal), asc(rewards.name)),
		getMultiplier(db, userId),
	]);
	return rows.map((r) => toApi(r, multiplier));
}

export async function findReward(db: Db, userId: string, id: string) {
	const [row] = await db.select().from(rewards).where(owned(userId, id));
	return row && toApi(row, await getMultiplier(db, userId));
}

export async function createReward(db: Db, userId: string, input: RewardInput) {
	const [row] = await db
		.insert(rewards)
		.values({ userId, name: input.name, kcal: input.kcal, url: input.url ?? null })
		.returning();
	if (!row) throw new Error("insert returned no row");
	return toApi(row, await getMultiplier(db, userId));
}

export async function updateReward(db: Db, userId: string, id: string, patch: RewardPatch) {
	const [row] = await db.update(rewards).set(patch).where(owned(userId, id)).returning();
	return row && toApi(row, await getMultiplier(db, userId));
}

export async function deleteReward(db: Db, userId: string, id: string) {
	const rows = await db.delete(rewards).where(owned(userId, id)).returning({ id: rewards.id });
	return rows.length > 0;
}

const toRedemption = (r: typeof redemptions.$inferSelect): Redemption => ({
	id: r.id,
	name: r.name,
	price: r.price,
	emailStatus: r.emailStatus,
	createdAt: r.createdAt.toISOString(),
});

export async function setEmailStatus(db: Db, id: string, emailStatus: Redemption["emailStatus"]) {
	await db.update(redemptions).set({ emailStatus }).where(eq(redemptions.id, id));
}

/** Spends the reward's price; null when the balance is short. */
export async function redeem(db: Db, userId: string, reward: Reward) {
	// shortcut: balance check and insert aren't serialised; fine for one owner tapping once, lock the row if that changes.
	const { balance } = await balanceOf(db, userId);
	if (balance < reward.price) return null;
	const [row] = await db.insert(redemptions).values({ userId, name: reward.name, price: reward.price }).returning();
	if (!row) throw new Error("insert returned no row");
	return toRedemption(row);
}

export async function listRedemptions(db: Db, userId: string, limit = 50) {
	const rows = await db
		.select()
		.from(redemptions)
		.where(eq(redemptions.userId, userId))
		.orderBy(desc(redemptions.createdAt))
		.limit(limit);
	return rows.map(toRedemption);
}

export async function deleteRedemption(db: Db, userId: string, id: string) {
	const rows = await db
		.delete(redemptions)
		.where(and(eq(redemptions.userId, userId), eq(redemptions.id, id)))
		.returning({ id: redemptions.id });
	return rows.length > 0;
}
