import { client as apiClient } from "@mylife/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { routeTree } from "./routeTree.gen";
import "./styles.css";

// Same-origin API (Vite proxies /v1 in dev); cookies carry the Better Auth session.
apiClient.setConfig({ credentials: "include", headers: { "X-Client-Platform": "web" } });

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
const router = createRouter({ routeTree, context: { queryClient }, defaultPreload: "intent" });

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}

// The service worker shows push reminders (and makes the app installable). No offline caching.
if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js");

const root = document.getElementById("root");
if (!root) throw new Error("#root missing");
createRoot(root).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	</StrictMode>,
);
