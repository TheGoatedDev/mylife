import { useListCalendarFeeds } from "@mylife/api-client";
import { authClient } from "@mylife/auth/client";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { CalendarDays, Ellipsis, Gift, Hourglass, LayoutGrid, ListChecks, LogOut, Settings } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { feedsSummary } from "@/features/settings/feed-status";
import { Moon } from "@/features/week/moon";
import { cn } from "@/lib/utils";

// Only built screens appear in the nav; Goals arrive with the solver (slice 5).
const nav = [
	{ to: "/", label: "Week", icon: CalendarDays },
	{ to: "/rules", label: "Rules", icon: ListChecks },
	{ to: "/block-types", label: "Block types", icon: LayoutGrid },
	{ to: "/fasting", label: "Fasting", icon: Hourglass },
	{ to: "/rewards", label: "Rewards", icon: Gift },
	{ to: "/settings", label: "Settings", icon: Settings },
] as const;
export function AppShell({ children }: { children: ReactNode }) {
	const { user } = useRouteContext({ from: "/_app" });
	const navigate = useNavigate();
	const [menuOpen, setMenuOpen] = useState(false);
	async function signOut() {
		await authClient.signOut();
		await navigate({ to: "/login", search: {} });
	}

	return (
		<div className="flex min-h-dvh flex-col md:flex-row">
			<nav
				aria-label="Main"
				className="flex items-center gap-1 border-b bg-card px-4 py-3 md:w-52 md:flex-col md:items-stretch md:border-r md:border-b-0 md:px-4 md:py-6"
			>
				<div className="mr-auto flex items-center gap-2.5 text-lg font-bold text-cream-100 md:mr-0 md:mb-8 md:px-2">
					<Moon fraction={0.7} size={22} />
					MyLife²
				</div>
				<div className="hidden md:contents">
					<NavLinks />
					<FeedCard />
					<div className="grid gap-2">
						<p className="truncate px-2 text-xs text-muted-foreground">{user.email}</p>
						<SignOut onClick={signOut} />
					</div>
				</div>
				{/* Phones: the links live behind a "…" menu instead of crowding the top bar. */}
				<Popover open={menuOpen} onOpenChange={setMenuOpen}>
					<PopoverTrigger asChild>
						<Button variant="ghost" size="icon-lg" aria-label="Menu" className="md:hidden">
							<Ellipsis />
						</Button>
					</PopoverTrigger>
					<PopoverContent align="end" className="w-56 gap-1 md:hidden">
						<NavLinks onNavigate={() => setMenuOpen(false)} />
						<p className="truncate border-t px-3 pt-2 text-xs text-muted-foreground">{user.email}</p>
						<SignOut onClick={signOut} />
					</PopoverContent>
				</Popover>
			</nav>
			<main className="flex min-w-0 flex-1">{children}</main>
		</div>
	);
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
	return nav.map(({ to, label, icon: Icon }) => (
		<Link
			key={to}
			to={to}
			onClick={onNavigate}
			activeOptions={{ exact: true, includeSearch: false }}
			className="flex items-center gap-2.5 rounded-md px-3 py-2 font-medium text-muted-foreground hover:bg-night-850 hover:text-cream-100 [&.active]:bg-night-800 [&.active]:font-semibold [&.active]:text-cream-100 [&.active_svg]:text-tide"
		>
			<Icon className="size-4" />
			{label}
		</Link>
	));
}

function SignOut({ onClick }: { onClick: () => void }) {
	return (
		<Button variant="ghost" onClick={onClick} className="justify-start text-muted-foreground">
			<LogOut />
			Sign out
		</Button>
	);
}

/** Calendar feed health in the rail; amber when one needs attention (DESIGN.md: feed card). */
function FeedCard() {
	const { data } = useListCalendarFeeds();
	if (!data) return null;
	const status = feedsSummary(data.data);
	return (
		<Link
			to="/settings"
			className="mt-auto mb-4 hidden gap-0.5 rounded-md bg-night-850 p-3 text-xs text-muted-foreground hover:text-cream-100 md:grid"
		>
			<span className="flex items-center gap-1.5 font-semibold text-cream-200">
				<span
					className={cn(
						"size-[7px] rounded-full",
						status.tone === "ok" ? "bg-tide" : status.tone === "warn" ? "bg-amber" : "bg-night-500",
					)}
					aria-hidden
				/>
				Calendars
			</span>
			{status.text}
		</Link>
	);
}
