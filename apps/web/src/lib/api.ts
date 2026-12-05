export type Problem = { title: string; status: number; code: string; detail?: string };

export class ApiError extends Error {
	constructor(readonly problem: Problem) {
		super(problem.title);
	}
}

export async function getJson<T>(path: string): Promise<T> {
	const res = await fetch(path, { credentials: "include", headers: { Accept: "application/json" } });
	if (!res.ok)
		throw new ApiError(await res.json().catch(() => ({ title: res.statusText, status: res.status, code: "unknown" })));
	return res.json() as Promise<T>;
}
