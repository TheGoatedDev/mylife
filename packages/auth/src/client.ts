import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";

// No baseURL: the SPA and API share an origin (Vite proxies /api in dev).
// oauthProviderClient: on the login and consent pages of an MCP client's OAuth flow, it sends the signed query along.
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });
