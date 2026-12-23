import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AuthCard } from "@/integrations/clerk/AuthCard";
import { ForgotPasswordForm } from "@/integrations/clerk/ForgotPasswordForm";

export const Route = createFileRoute("/forgot-password")({
	head: () => ({ meta: [{ title: "Reset password — Satisfactory Planner" }] }),
	component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
	const router = useRouter();
	return (
		<AuthCard title="Reset password" classNames={{ root: "min-h-[70vh]" }}>
			<ForgotPasswordForm onSuccess={() => router.navigate({ to: "/" })} />
		</AuthCard>
	);
}
