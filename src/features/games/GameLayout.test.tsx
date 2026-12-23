import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Route as GameRoute } from "#/routes/g.$gameId";

vi.mock("@clerk/react", () => ({
	useAuth: () => ({ isLoaded: true, isSignedIn: true, userId: "first" }),
	RedirectToSignIn: () => null,
}));
vi.mock("convex/react", () => ({
	useConvexAuth: () => ({ isAuthenticated: true, isLoading: false }),
	useQuery: () => [{ _id: "a" }, { _id: "b" }],
}));

function BrokenFactory(): never {
	throw new Error("Factory unavailable");
}

it.each(["a", "b"])(
	"recovers after navigating from a failed factory to game %s",
	async (gameId) => {
		const root = createRootRoute();
		const game = createRoute({
			getParentRoute: () => root,
			path: "/g/$gameId",
			component: GameRoute.options.component,
		});
		const factory = createRoute({
			getParentRoute: () => game,
			path: "/factories/$factoryId",
			component: BrokenFactory,
		});
		const map = createRoute({
			getParentRoute: () => game,
			path: "/map",
			component: () => <p>Map ready</p>,
		});
		const router = createRouter({
			routeTree: root.addChildren([game.addChildren([factory, map])]),
			history: createMemoryHistory({ initialEntries: ["/g/a/factories/bad"] }),
		});
		render(<RouterProvider router={router} />);
		await screen.findByText(/couldn’t load this page/);
		await act(async () => {
			await router.navigate({ to: "/g/$gameId/map", params: { gameId } });
		});
		expect(screen.getByText("Map ready")).toBeDefined();
	},
);
