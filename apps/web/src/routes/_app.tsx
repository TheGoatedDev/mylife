import { authClient } from "@mylife/auth/client";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/features/shell/app-shell";

export const Route = createFileRoute("/_app")({
	beforeLoad: async ({ location }) => {
		const { data } = await authClient.getSession();
		if (!data) throw redirect({ to: "/login", search: { redirect: location.href } });
		return { user: data.user };
	},
	component: () => (
		<AppShell>
			<Outlet />
		</AppShell>
	),
});
