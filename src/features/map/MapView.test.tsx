import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import MapView from "./MapView";

it("replaces missing terrain tiles without obscuring map content", async () => {
	const { container } = render(
		<MapView>
			<span>Factory marker</span>
		</MapView>,
	);
	const tile = await waitFor(() => {
		const image = container.querySelector("img.leaflet-tile");
		if (!image) throw new Error("Missing Leaflet tile");
		return image;
	});
	expect(screen.queryByRole("status")).toBeNull();
	fireEvent.error(tile);
	expect(tile).toHaveAttribute("src", "/map-grid.svg");
	fireEvent.load(tile);
	expect(screen.getByRole("status")).toHaveTextContent("Grid shown");
	expect(screen.getByText("Factory marker")).toBeInTheDocument();
});
