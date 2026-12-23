import { createFileRoute } from "@tanstack/react-router";
import { AccountPanel } from "#/features/account/AccountPanel";
import { SessionGate } from "#/integrations/clerk/SessionGate";

export const Route = createFileRoute("/account")({
	head: () => ({ meta: [{ title: "Account — Satisfactory Planner" }] }),
	ssr: false,
	component: () => (
		<SessionGate accountOnly>
			<AccountPanel />
		</SessionGate>
	),
});
