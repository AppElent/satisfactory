import { useAuth } from "@clerk/react";
import { ConvexQueryClient } from "@convex-dev/react-query";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { env } from "#/env";

const convexQueryClient = new ConvexQueryClient(env.VITE_CONVEX_URL);

export default function AppConvexProvider({
	children,
}: {
	children: React.ReactNode;
}) {
	// A direct account switch must wait for a fresh backend handshake.
	const { userId } = useAuth();
	return (
		<ConvexProviderWithClerk
			key={userId ?? "guest"}
			client={convexQueryClient.convexClient}
			useAuth={useAuth}
		>
			{children}
		</ConvexProviderWithClerk>
	);
}
