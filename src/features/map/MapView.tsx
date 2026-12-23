import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { type ReactNode, useMemo, useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import {
	BACKGROUND_SIZE,
	MAX_NATIVE_ZOOM,
	MAX_ZOOM,
	MIN_ZOOM,
	TILE_SIZE,
	TILE_URL,
	ZOOM_RATIO,
} from "./config";

// World extent in CRS.Simple latLng units (raster pixels ÷ reference scale).
const EDGE = BACKGROUND_SIZE / 2 ** ZOOM_RATIO; // 160
const WORLD_BOUNDS = L.latLngBounds([-EDGE, 0], [0, EDGE]);

export default function MapView({ children }: { children?: ReactNode }) {
	const [missing, setMissing] = useState(false);
	const handlers = useMemo<L.LeafletEventHandlerFnMap>(() => {
		// The replacement image also emits tileload. Only removing that tile
		// removes the gap, for example when panning to working terrain.
		const failed = new Set<HTMLElement>();
		function remove({ tile }: L.TileEvent) {
			if (failed.delete(tile) && failed.size === 0) setMissing(false);
		}
		return {
			tileerror({ tile }) {
				if (!tile.isConnected) return;
				failed.add(tile);
				setMissing(true);
			},
			tileunload: remove,
			tileabort: remove,
		};
	}, []);
	return (
		<div className="relative">
			<MapContainer
				crs={L.CRS.Simple}
				bounds={WORLD_BOUNDS}
				maxBounds={WORLD_BOUNDS}
				minZoom={MIN_ZOOM}
				maxZoom={MAX_ZOOM}
				style={{
					height: "70vh",
					width: "100%",
					background: "var(--bg-inset)",
					borderRadius: "0.75rem",
				}}
			>
				<TileLayer
					url={TILE_URL}
					errorTileUrl="/map-grid.svg"
					eventHandlers={handlers}
					tileSize={TILE_SIZE}
					minNativeZoom={MIN_ZOOM}
					maxNativeZoom={MAX_NATIVE_ZOOM}
					bounds={WORLD_BOUNDS}
					noWrap
				/>
				{children}
			</MapContainer>
			{missing && (
				<p
					role="status"
					className="pointer-events-none absolute inset-x-3 bottom-7 z-[1000] mx-auto w-fit rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-center text-xs text-[var(--text-primary)] shadow-md"
				>
					Grid shown where terrain is unavailable.
				</p>
			)}
		</div>
	);
}
