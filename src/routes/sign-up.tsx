import { SignUp } from "@clerk/react";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/sign-up")({
	ssr: false,
	head: () => ({
		meta: [{ title: "Create your account — Satisfactory Planner" }],
	}),
	component: SignUpPage,
});

function SignUpPage() {
	return (
		<div className="flex min-h-[70vh] items-center justify-center p-4">
			<SignUp routing="hash" fallbackRedirectUrl="/" />
		</div>
	);
}
