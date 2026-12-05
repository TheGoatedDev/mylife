import { authClient } from "@mylife/auth/client";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { LoginForm } from "@/features/auth/login-form";

export const Route = createFileRoute("/login")({
	validateSearch: z.object({ redirect: z.string().optional() }),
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
