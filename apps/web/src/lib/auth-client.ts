import { createAuthClient } from "better-auth/react";

// Same origin: Vite proxies /api in dev; the API serves the SPA in production.
export const authClient = createAuthClient({ baseURL: window.location.origin });
