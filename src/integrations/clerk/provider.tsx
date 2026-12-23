import { ClerkProvider } from "@clerk/react";
import { env } from "#/env";
import { ReportingUser } from "@/monitoring/ReportingUser";

export default function AppClerkProvider({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<ClerkProvider
			publishableKey={env.VITE_CLERK_PUBLISHABLE_KEY}
			appearance={{
				elements: {
					logoImage: { filter: "invert(1)" },
					socialButtonsBlockButton: {
						color: "var(--auth-fg)",
						border: "1px solid var(--graphite-400) !important",
					},
					socialButtonsBlockButtonText: { color: "var(--auth-fg)" },
					formFieldInputShowPasswordButton: { color: "var(--auth-fg)" },
					formFieldInput: {
						border: "1px solid var(--graphite-400) !important",
					},
				},
				variables: {
					colorBackground: "var(--auth-card-bg)",
					colorForeground: "var(--auth-fg)",
					colorMutedForeground: "var(--auth-muted)",
					colorInput: "var(--auth-field-bg)",
					colorInputForeground: "var(--auth-fg)",
					colorPrimary: "var(--auth-accent)",
					colorPrimaryForeground: "var(--auth-accent-fg)",
				},
			}}
			afterSignOutUrl="/"
			signInUrl="/sign-in"
			signUpUrl="/sign-up"
		>
			<ReportingUser />
			{children}
		</ClerkProvider>
	);
}
