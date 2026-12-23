import { fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import { afterEach, expect, it, vi } from "vitest";
import type { Id } from "#convex/_generated/dataModel";
import { ActiveGameProvider, useActiveGame } from "./ActiveGame";
import GameSettings from "./GameSettings";

const identity = { userId: "first" };
const backend = { isAuthenticated: true };
const query = vi.fn();
vi.mock("@clerk/react", () => ({ useAuth: () => identity }));
vi.mock("convex/react", () => ({
	useConvexAuth: () => backend,
	useQuery: (...args: unknown[]) => query(...args),
	useMutation: () => vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
	useParams: () => ({ gameId: "one" }),
	useNavigate: () => vi.fn(),
}));

function Current() {
	const { id, select } = useActiveGame();
	return (
		<button type="button" onClick={() => select("one" as Id<"games">)}>
			{id ?? "Choose"}
		</button>
	);
}
afterEach(() => {
	identity.userId = "first";
	backend.isAuthenticated = true;
	localStorage.clear();
	query.mockReset();
});

it("ignores unscoped preferences and resets them on account switch or session loss", () => {
	localStorage.setItem("activeGameId", "old");
	const page = () => (
		<ActiveGameProvider>
			<Current />
		</ActiveGameProvider>
	);
	const { rerender } = render(page());
	fireEvent.click(screen.getByText("Choose"));
	expect(screen.getByText("one")).toBeDefined();
	identity.userId = "second";
	rerender(page());
	expect(screen.getByText("Choose")).toBeDefined();
	identity.userId = "first";
	backend.isAuthenticated = false;
	rerender(page());
	expect(screen.getByText("Choose")).toBeDefined();
	backend.isAuthenticated = true;
	rerender(page());
	expect(screen.getByText("one")).toBeDefined();
});

it.each(["viewer", "editor", "owner"])(
	"subscribes to invitations only after confirming ownership (%s)",
	(role) => {
		const game = { role, name: "Forge" };
		let loaded = false;
		query.mockImplementation((ref, args) => {
			switch (getFunctionName(ref)) {
				case "games:get":
					return loaded ? game : undefined;
				case "games:listInvites":
					expect(args).toEqual(
						loaded && role === "owner" ? { gameId: "one" } : "skip",
					);
					return [];
				case "games:members":
					return [];
				default:
					throw Error("Unexpected subscription");
			}
		});
		const { rerender } = render(<GameSettings />);
		loaded = true;
		rerender(<GameSettings />);
		expect(
			query.mock.calls.filter(
				([ref]) => getFunctionName(ref) === "games:listInvites",
			).length,
		).toBeGreaterThanOrEqual(2);
		expect(screen.queryByText("Create + copy link") !== null).toBe(
			role === "owner",
		);
	},
);
