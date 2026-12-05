import * as webpush from "web-push";

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type Pusher = {
	publicKey: string;
	/** Sends one notification; resolves with the push service's status code (404/410 = subscription is gone). */
	send(sub: PushSub, payload: { title: string; body: string; tag?: string; url?: string }): Promise<number>;
};

/** Real Web Push sender, or undefined when VAPID keys aren't configured (push then reads as off). */
export function createPusher(keys: { publicKey?: string; privateKey?: string; subject: string }): Pusher | undefined {
	if (!keys.publicKey || !keys.privateKey) return undefined;
	webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
	return {
		publicKey: keys.publicKey,
		async send(sub, payload) {
			try {
				const res = await webpush.sendNotification(
					{ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
					JSON.stringify(payload),
					{ TTL: 600, urgency: "high" },
				);
				return res.statusCode;
			} catch (err) {
				const status = (err as { statusCode?: number }).statusCode;
				if (status) return status;
				throw err;
			}
		},
	};
}
