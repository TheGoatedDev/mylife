import { zodResolver } from "@hookform/resolvers/zod";
import { authClient } from "@mylife/auth/client";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Moon } from "@/features/week/moon";

const loginSchema = z.object({
	email: z.email("Enter a valid email"),
	password: z.string().min(1, "Enter your password"),
});
type LoginValues = z.infer<typeof loginSchema>;

export function LoginForm({ redirectTo }: { redirectTo: string }) {
	const navigate = useNavigate();
	const [error, setError] = useState<string | null>(null);
	const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

	async function onSubmit(values: LoginValues) {
		setError(null);
		const { data, error } = await authClient.signIn.email(values);
		if (error) {
			setError(error.status === 401 ? "Email or password is wrong." : "Couldn't sign in. Try again.");
			return;
		}
		// Signing in during an app's OAuth flow: carry on to the consent page.
		if (data?.redirect && data.url) return window.location.assign(data.url);
		await navigate({ to: redirectTo });
	}

	return (
		<main className="grid min-h-dvh place-items-center px-4">
			<div className="w-full max-w-sm">
				<div className="mb-8 flex items-center gap-3">
					<Moon fraction={0.7} size={28} />
					<h1 className="text-xl font-semibold text-cream-100">MyLife²</h1>
				</div>
				<form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-6">
					<FieldGroup>
						<Controller
							name="email"
							control={form.control}
							render={({ field, fieldState }) => (
								<Field data-invalid={fieldState.invalid}>
									<FieldLabel htmlFor="email">Email</FieldLabel>
									<Input {...field} id="email" type="email" autoComplete="username" aria-invalid={fieldState.invalid} />
									{fieldState.error && <FieldError errors={[fieldState.error]} />}
								</Field>
							)}
						/>
						<Controller
							name="password"
							control={form.control}
							render={({ field, fieldState }) => (
								<Field data-invalid={fieldState.invalid}>
									<FieldLabel htmlFor="password">Password</FieldLabel>
									<Input
										{...field}
										id="password"
										type="password"
										autoComplete="current-password"
										aria-invalid={fieldState.invalid}
									/>
									{fieldState.error && <FieldError errors={[fieldState.error]} />}
								</Field>
							)}
						/>
					</FieldGroup>
					{error && (
						<p role="alert" className="rounded-md bg-amber-soft px-3 py-2 text-sm text-cream-100">
							{error}
						</p>
					)}
					<Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
						{form.formState.isSubmitting ? "Signing in…" : "Sign in"}
					</Button>
				</form>
			</div>
		</main>
	);
}
