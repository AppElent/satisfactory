import { ClerkProvider } from "@clerk/react";
import { env } from "#/env";

export default function AppClerkProvider({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<ClerkProvider
			publishableKey={env.VITE_CLERK_PUBLISHABLE_KEY}
			appearance={{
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
			{children}
		</ClerkProvider>
	);
}
