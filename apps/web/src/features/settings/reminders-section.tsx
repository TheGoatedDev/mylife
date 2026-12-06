import {
	useCreatePushSubscription,
	useDeletePushSubscription,
	useGetPushConfigSuspense,
	useSendTestPush,
} from "@mylife/api-client";
import { Bell, BellOff, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { problemMessage } from "@/lib/problem";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
// iOS only allows push for apps added to the Home Screen.
const iosBrowserTab = () =>
	/iPad|iPhone|iPod/.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches;

/** VAPID public keys come base64url-encoded; pushManager wants the raw bytes. */
function keyBytes(base64url: string) {
	const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
	return Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

export function RemindersSection() {
	const { data: config } = useGetPushConfigSuspense();
	const save = useCreatePushSubscription();
	const remove = useDeletePushSubscription();
	const test = useSendTestPush();
	const [sub, setSub] = useState<PushSubscription | null>();
	const [busy, setBusy] = useState(false);
	const canPush = supported();

	useEffect(() => {
		if (!canPush) return;
		void navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then(setSub);
	}, [canPush]);

	async function turnOn(publicKey: string) {
		setBusy(true);
		try {
			if ((await Notification.requestPermission()) !== "granted") {
				toast.error("Notifications are blocked. Allow them for MyLife² in your browser settings.");
				return;
			}
			const reg = await navigator.serviceWorker.ready;
			const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
			const { endpoint, keys } = s.toJSON();
			await save.mutateAsync({
				body: { endpoint: endpoint as string, keys: keys as { p256dh: string; auth: string } },
			});
			setSub(s);
			toast.success("Reminders on for this device");
		} catch (e) {
			toast.error(problemMessage(e));
		} finally {
			setBusy(false);
		}
	}

	async function turnOff(s: PushSubscription) {
		setBusy(true);
		try {
			await remove.mutateAsync({ query: { endpoint: s.endpoint } });
			await s.unsubscribe();
			setSub(null);
			toast.success("Reminders off for this device");
		} catch (e) {
			toast.error(problemMessage(e));
		} finally {
			setBusy(false);
		}
	}

	let body: React.ReactNode;
	if (!config.publicKey) body = <Note>Reminders aren't set up on this server (no VAPID keys).</Note>;
	else if (!canPush)
		body = (
			<Note>
				{iosBrowserTab()
					? "On iPhone, add MyLife² to your Home Screen (Share → Add to Home Screen), then open it from there."
					: "This browser can't show push notifications."}
			</Note>
		);
	else if (sub === undefined)
		body = null; // still checking
	else
		body = (
			<div className="flex flex-wrap gap-2">
				{sub ? (
					<>
						<Button
							variant="outline"
							disabled={test.isPending}
							onClick={() =>
								test
									.mutateAsync(undefined)
									.then((r) => toast.success(`Test sent to ${r.sent} ${r.sent === 1 ? "device" : "devices"}`))
									.catch((e) => toast.error(problemMessage(e)))
							}
						>
							<Send />
							Send a test
						</Button>
						<Button variant="ghost" className="text-muted-foreground" disabled={busy} onClick={() => turnOff(sub)}>
							<BellOff />
							Turn off on this device
						</Button>
					</>
				) : (
					<Button disabled={busy} onClick={() => turnOn(config.publicKey as string)}>
						<Bell />
						Turn on reminders
					</Button>
				)}
			</div>
		);

	return (
		<section aria-labelledby="reminders-heading" className="grid gap-5 rounded-lg bg-card p-5">
			<div>
				<h2 id="reminders-heading" className="text-base font-semibold text-cream-100">
					Reminders
				</h2>
				<p className="mt-1 max-w-prose text-sm text-muted-foreground">
					A notification shortly before a block starts. Choose which block types remind you, and how early, in Block
					types.
					{sub && " On for this device."}
				</p>
			</div>
			{body}
		</section>
	);
}

const Note = ({ children }: { children: React.ReactNode }) => (
	<p className="text-sm text-muted-foreground">{children}</p>
);
