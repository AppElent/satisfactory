import { SignIn } from "@clerk/react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sign-in")({
	ssr: false,
	head: () => ({ meta: [{ title: "Sign in — Satisfactory Planner" }] }),
	component: SignInPage,
});

function SignInPage() {
	return (
		<div className="flex min-h-[70vh] items-center justify-center p-4">
			<SignIn routing="hash" fallbackRedirectUrl="/" />
		</div>
	);
}
