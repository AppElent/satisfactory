import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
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

it("clears the warning after zoom aborts the last pending replacement", async () => {
	const width = vi
		.spyOn(HTMLElement.prototype, "clientWidth", "get")
		.mockReturnValue(768);
	const height = vi
		.spyOn(HTMLElement.prototype, "clientHeight", "get")
		.mockReturnValue(640);
	const { container } = render(<MapView />);
	const tiles = await waitFor(() => {
		const images =
			container.querySelectorAll<HTMLImageElement>("img.leaflet-tile");
		expect(images.length).toBeGreaterThan(1);
		return images;
	});
	width.mockRestore();
	height.mockRestore();
	const [pending, working] = tiles;
	const source = working.src;
	fireEvent.load(working);
	fireEvent.error(pending);
	expect(working.src).toBe(source);
	expect(screen.getByRole("status")).toHaveTextContent("Grid shown");
	Object.defineProperty(pending, "complete", { value: false });
	fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
	await waitFor(() => expect(pending.isConnected).toBe(false));
	await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
});
