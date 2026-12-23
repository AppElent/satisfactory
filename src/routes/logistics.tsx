import { createFileRoute } from "@tanstack/react-router";
import { GameShortcut } from "#/features/games/ActiveGame";

export const Route = createFileRoute("/logistics")({
	ssr: false,
	component: () => <GameShortcut page="logistics" />,
});
