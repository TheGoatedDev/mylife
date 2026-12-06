/** @jsxRuntime automatic */
/** @jsxImportSource react */
// Pragmas: tsx in the API ignores this package's tsconfig and would compile JSX to React.createElement.
import {
	Body,
	Button,
	Container,
	Head,
	Heading,
	Hr,
	Html,
	Preview,
	render,
	Section,
	Text,
} from "@react-email/components";

export type RedeemEmailProps = { who: string; reward: string; price: number; balance: number; link: string };

const kcal = (n: number) => `${n.toLocaleString("en-GB")} kcal`;
// Brand colours from DESIGN.md; email clients need inline styles.
const c = { night: "#091521", card: "#122335", cream: "#F3EEE1", muted: "#B9C3CC", tide: "#3FB8AF", ink: "#062421" };

export function RedeemEmail({ who, reward, price, balance, link }: RedeemEmailProps) {
	return (
		<Html lang="en">
			<Head />
			<Preview>
				{who} earned a {reward}
			</Preview>
			<Body
				style={{ backgroundColor: c.night, fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif", margin: 0 }}
			>
				<Container style={{ maxWidth: 480, margin: "0 auto", padding: "32px 16px" }}>
					<Text style={{ color: c.tide, fontSize: 13, fontWeight: 600, letterSpacing: 1, margin: 0 }}>
						MYLIFE REWARDS
					</Text>
					<Section style={{ backgroundColor: c.card, borderRadius: 12, padding: 24, marginTop: 12 }}>
						<Heading style={{ color: c.cream, fontSize: 24, margin: "0 0 8px" }}>
							{who} redeemed {reward} 🎉
						</Heading>
						<Text style={{ color: c.muted, fontSize: 15, lineHeight: "22px", margin: 0 }}>
							Paid for with workouts: {kcal(price)} of earned kcal.
						</Text>
						<Hr style={{ borderColor: "#24384D", margin: "20px 0" }} />
						<Text style={{ color: c.cream, fontSize: 15, margin: 0 }}>
							Balance left: <strong>{kcal(balance)}</strong>
						</Text>
						<Button
							href={link}
							style={{
								backgroundColor: c.tide,
								color: c.ink,
								borderRadius: 8,
								padding: "10px 16px",
								fontWeight: 600,
								fontSize: 14,
								marginTop: 20,
							}}
						>
							Open Rewards
						</Button>
					</Section>
				</Container>
			</Body>
		</Html>
	);
}

/** Subject, HTML and plain-text parts of the redeem email. */
export async function redeemEmail(props: RedeemEmailProps) {
	const el = <RedeemEmail {...props} />;
	return {
		subject: `${props.who} redeemed ${props.reward}`,
		html: await render(el),
		text: await render(el, { plainText: true }),
	};
}
