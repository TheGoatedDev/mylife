import { createHash, randomBytes } from "node:crypto";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { type APIRequestContext, expect, type Page, request as playwrightRequest, test } from "@playwright/test";
import { expectNoAxeViolations } from "./axe";
import { FIXTURE_PORT } from "./global-setup";
import { OWNER } from "./owner";

// The redirect target never has to answer: the test reads the code off the URL.
const REDIRECT = `http://127.0.0.1:${FIXTURE_PORT}/callback`;
const b64url = (b: Buffer) => b.toString("base64url");

/** What an MCP client does before the browser part: register itself (no cookies) and build the authorize URL. */
async function startAuthorization(baseURL: string, name: string) {
	const request = await playwrightRequest.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
	const reg = await request.post("/api/auth/oauth2/register", {
		data: {
			client_name: name,
			application_type: "native",
			redirect_uris: [REDIRECT],
			token_endpoint_auth_method: "none",
		},
	});
	expect(reg.status(), await reg.text()).toBe(201);
	const { client_id } = await reg.json();
	const verifier = b64url(randomBytes(32));
	const url = `/api/auth/oauth2/authorize?${new URLSearchParams({
		response_type: "code",
		client_id,
		redirect_uri: REDIRECT,
		scope: "openid offline_access mylife:read mylife:write",
		state: "e2e",
		code_challenge: b64url(createHash("sha256").update(verifier).digest()),
		code_challenge_method: "S256",
		resource: `${baseURL}/mcp`,
	})}`;
	return { clientId: client_id as string, verifier, url, request };
}

/** Allow on the consent page with only "See your week", then swap the code for a token. */
async function consentReadOnly(
	page: Page,
	request: APIRequestContext,
	baseURL: string,
	auth: { clientId: string; verifier: string },
	name: string,
) {
	await expect(page.getByRole("heading", { name: `Connect ${name}?` })).toBeVisible();
	await expect(page.getByRole("switch", { name: /See your week/ })).toBeChecked();
	await page.getByRole("switch", { name: /Change your calendar/ }).click();
	await expectNoAxeViolations(page, "consent page");
	const callback = page.waitForRequest((r) => r.url().startsWith(REDIRECT));
	await page.getByRole("button", { name: "Allow" }).click();
	const code = new URL((await callback).url()).searchParams.get("code");
	expect(code).toBeTruthy();
	const token = await request.post("/api/auth/oauth2/token", {
		form: {
			grant_type: "authorization_code",
			code: code as string,
			redirect_uri: REDIRECT,
			client_id: auth.clientId,
			code_verifier: auth.verifier,
			resource: `${baseURL}/mcp`,
		},
	});
	expect(token.status()).toBe(200);
	return (await token.json()).access_token as string;
}

async function mcp(baseURL: string, accessToken: string) {
	const client = new Client({ name: "e2e", version: "1.0.0" });
	await client.connect(
		new StreamableHTTPClientTransport(new URL(`${baseURL}/mcp`), {
			requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
		}),
	);
	return client;
}

test("connect an app read-only, use it, then disconnect it in Settings", async ({ page, baseURL }) => {
	const base = baseURL as string;
	const auth = await startAuthorization(base, "E2E agent");
	await page.goto(auth.url);
	const token = await consentReadOnly(page, auth.request, base, auth, "E2E agent");

	const client = await mcp(base, token);
	const tools = (await client.listTools()).tools.map((t) => t.name);
	expect(tools).toContain("whats_next");
	expect(tools).not.toContain("place_block");
	const next = await client.callTool({ name: "whats_next", arguments: {} });
	expect(JSON.stringify(next)).toContain("Now:");

	await page.goto("/settings");
	const section = page.getByRole("region", { name: "Connected apps" });
	await expect(section.getByText("E2E agent")).toBeVisible();
	await expect(section.getByText(/See your week/)).toBeVisible();
	await expectNoAxeViolations(page, "settings with a connected app");
	await section.getByRole("button", { name: "Disconnect E2E agent" }).click();
	await expect(page.getByText("E2E agent disconnected")).toBeVisible();
	await expect(section.getByText("No apps connected.")).toBeVisible();
	await expect(client.callTool({ name: "whats_next", arguments: {} })).rejects.toThrow();
});

test("signing in during the flow carries on to the consent page", async ({ browser, baseURL }) => {
	const base = baseURL as string;
	const auth = await startAuthorization(base, "Phone agent");
	const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, reducedMotion: "reduce" });
	const page = await context.newPage();
	await page.goto(`${base}${auth.url}`);
	await expect(page).toHaveURL(/\/login\?/);
	await page.getByLabel("Email").fill(OWNER.email);
	await page.getByLabel("Password").fill(OWNER.password);
	await page.getByRole("button", { name: "Sign in" }).click();
	await expect(page).toHaveURL(/\/oauth\/consent\?/);
	await consentReadOnly(page, auth.request, base, auth, "Phone agent");
	await context.close();
});
