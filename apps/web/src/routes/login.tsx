import { authClient } from "@mylife/auth/client";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { LoginForm } from "@/features/auth/login-form";

export const Route = createFileRoute("/login")({
	// Loose: an OAuth flow passes its signed query through this page.
	validateSearch: z.looseObject({ redirect: z.string().optional() }),
	beforeLoad: async () => {
		const { data } = await authClient.getSession();
		if (data) throw redirect({ to: "/" });
	},
	component: LoginPage,
});

function LoginPage() {
	const { redirect: to } = Route.useSearch();
	return <LoginForm redirectTo={to?.startsWith("/") ? to : "/"} />;
}
