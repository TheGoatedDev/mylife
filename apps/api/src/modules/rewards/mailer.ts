import { Resend } from "resend";

export type Mail = { to: string; cc: string[]; subject: string; html: string; text: string };
/** Sends one email; throws when the provider refuses it. */
export type Mailer = { send(mail: Mail): Promise<void> };

/** Resend mailer, or undefined when there's no API key: email is off. */
export function createMailer({ apiKey, from }: { apiKey?: string; from: string }): Mailer | undefined {
	if (!apiKey) return undefined;
	const resend = new Resend(apiKey);
	return {
		async send(mail) {
			const { error } = await resend.emails.send({ from, ...mail, cc: mail.cc.length ? mail.cc : undefined });
			if (error) throw new Error(`resend: ${error.name}`);
		},
	};
}
