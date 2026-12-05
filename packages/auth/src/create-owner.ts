import type { Auth } from "./server";

// Mirrors Better Auth's own sign-up: hash, create user, link credential account.
export async function createOwner(
	auth: Auth,
	{ email, password, name }: { email: string; password: string; name: string },
) {
	const ctx = await auth.$context;
	if (await ctx.internalAdapter.findUserByEmail(email.toLowerCase())) throw new Error(`user ${email} already exists`);
	const hash = await ctx.password.hash(password);
	const user = await ctx.internalAdapter.createUser(
		{ email: email.toLowerCase(), name, emailVerified: true },
		{ method: "email-password" },
	);
	await ctx.internalAdapter.linkAccount({
		userId: user.id,
		providerId: "credential",
		accountId: user.id,
		password: hash,
	});
	return user;
}
