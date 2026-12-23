import {
	createFileRoute,
	Link,
	Outlet,
	useParams,
	useRouterState,
} from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { useEffect } from "react";
import { useActiveGame } from "#/features/games/ActiveGame";
import { SessionGate } from "#/integrations/clerk/SessionGate";
import { api } from "#convex/_generated/api";

export const Route = createFileRoute("/g/$gameId")({
	component: GameLayout,
});

function GameGuard() {
	const { gameId } = useParams({ from: "/g/$gameId" });
	const games = useQuery(api.games.listMine);
	const game = games?.find((g) => g._id === gameId);
	const { id, select } = useActiveGame();
	useEffect(() => {
		if (game && game._id !== id) select(game._id);
		else if (games && !game && gameId === id) select(null);
	}, [game, games, id, select, gameId]);
	if (games === undefined) {
		return <main className="page-wrap px-4 py-10 text-sm">Loading…</main>;
	}
	if (!game) {
		return (
			<main className="page-wrap px-4 py-10">
				<p className="text-sm text-[var(--text-muted)]">
					You don't have access to this game.{" "}
					<Link to="/games" className="underline">
						Your games
					</Link>
				</p>
			</main>
		);
	}
	return <Outlet key={gameId} />;
}

function GameLayout() {
	// The requested URL may change before the old, failing outlet unmounts.
	// Reset recovery with the router’s committed match instead.
	const pathname = useRouterState({
		select: (state) => state.matches.at(-1)?.pathname,
	});
	return (
		<SessionGate
			key={pathname}
			signedOut={
				<main className="page-wrap px-4 py-10 text-center">
					<p className="text-sm text-[var(--text-muted)]">
						Sign in to open this game.
					</p>
					<div className="mt-4">
						<Link
							to="/sign-in"
							className="rounded-lg bg-[var(--orange-500)] px-4 py-2 text-sm font-medium text-[var(--text-on-accent)]"
						>
							Sign in
						</Link>
					</div>
				</main>
			}
		>
			<GameGuard />
		</SessionGate>
	);
}
