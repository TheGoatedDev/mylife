import { createAuthClient } from "better-auth/react";

// No baseURL: the SPA and API share an origin (Vite proxies /api in dev).
export const authClient = createAuthClient();
