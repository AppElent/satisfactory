import { useAuth } from "@clerk/react";
import { Navigate } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { SessionGate } from "#/integrations/clerk/SessionGate";
import type { Id } from "#convex/_generated/dataModel";

type GameId = Id<"games"> | null;
const Selection = createContext<{
	id: GameId;
	select: (gameId: GameId) => void;
}>({ id: null, select: () => {} });

export function useActiveGame() {
	return useContext(Selection);
}

export function ActiveGameProvider({ children }: { children: ReactNode }) {
	const { userId } = useAuth();
	const { isAuthenticated } = useConvexAuth();
	return (
		<Preference key={userId} userId={userId} ready={isAuthenticated}>
			{children}
		</Preference>
	);
}

// This is a navigation preference only. GameGuard still checks membership.
// Ignore the legacy unscoped key since it has no verifiable owner.
function Preference({
	userId,
	ready,
	children,
}: {
	userId: string | null | undefined;
	ready: boolean;
	children: ReactNode;
}) {
	const key = userId ? `activeGameId:${userId}` : null;
	const [current, setCurrent] = useState<GameId>(() => {
		try {
			return key ? (localStorage.getItem(key) as GameId) : null;
		} catch {
			return null;
		}
	});
	const select = (id: GameId) => {
		if (!key || !ready) return;
		setCurrent(id);
		try {
			if (id) localStorage.setItem(key, id);
			else localStorage.removeItem(key);
		} catch {
			// A browser can disable storage. In-memory navigation still works.
		}
	};
	return (
		<Selection.Provider value={{ id: ready ? current : null, select }}>
			{children}
		</Selection.Provider>
	);
}

export function GameShortcut({
	page,
}: {
	page: "map" | "logistics" | "factories";
}) {
	const { id } = useActiveGame();
	return (
		<SessionGate signedOut={<Navigate to="/games" replace />}>
			{id ? (
				<Navigate to={`/g/$gameId/${page}`} params={{ gameId: id }} replace />
			) : (
				<Navigate to="/games" replace />
			)}
		</SessionGate>
	);
}
