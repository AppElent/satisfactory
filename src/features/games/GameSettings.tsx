import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { useActiveGame } from "#/features/games/ActiveGame";
import { api } from "#convex/_generated/api";
import type { Id } from "#convex/_generated/dataModel";
import { useGameId } from "./useGameId";

export default function GameSettings() {
	const gameId = useGameId();
	const { select } = useActiveGame();
	const game = useQuery(api.games.get, gameId ? { gameId } : "skip");
	const members = useQuery(api.games.members, gameId ? { gameId } : "skip");
	const invites = useQuery(
		api.games.listInvites,
		gameId && game?.role === "owner" ? { gameId } : "skip",
	);
	const createInvite = useMutation(api.games.createInvite);
	const revokeInvite = useMutation(api.games.revokeInvite);
	const removeMember = useMutation(api.games.removeMember);
	const rename = useMutation(api.games.rename);
	const removeGame = useMutation(api.games.remove);
	const navigate = useNavigate();
	const [role, setRole] = useState<"editor" | "viewer">("editor");
	const [name, setName] = useState("");
	const [description, setDescription] = useState("");

	useEffect(() => {
		if (game) {
			setName(game.name);
			setDescription(game.description ?? "");
		}
	}, [game]);

	if (!game)
		return <main className="page-wrap px-4 py-8 text-sm">Loading…</main>;
	const isOwner = game.role === "owner";

	const invite = async () => {
		const token = await createInvite({ gameId, role });
		await navigator.clipboard
			.writeText(`${window.location.origin}/invite/${token}`)
			.catch(() => {});
	};

	return (
		<main className="page-wrap flex flex-col gap-6 px-4 py-8">
			<h1 className="text-2xl font-bold text-[var(--text-primary)]">
				{game.name} — settings
			</h1>

			<section className="flex flex-col gap-2">
				<h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
					Members
				</h2>
				{members?.map((m) => (
					<div key={m._id} className="flex items-center gap-3 text-sm">
						<span className="flex-1">{m.userId}</span>
						<span className="capitalize text-[var(--text-muted)]">
							{m.role}
						</span>
						{isOwner && m.role !== "owner" && (
							<button
								type="button"
								onClick={() => removeMember({ gameId, userId: m.userId })}
								className="text-[var(--text-muted)] hover:text-red-500"
							>
								Remove
							</button>
						)}
					</div>
				))}
			</section>

			{isOwner && (
				<section className="flex flex-col gap-2">
					<h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
						Invite link
					</h2>
					<div className="flex gap-2">
						<select
							aria-label="Invite role"
							value={role}
							onChange={(e) => setRole(e.target.value as "editor" | "viewer")}
							className="rounded-md border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-1 text-sm capitalize"
						>
							<option value="editor">editor</option>
							<option value="viewer">viewer</option>
						</select>
						<button
							type="button"
							onClick={invite}
							className="rounded-lg bg-[var(--orange-500)] px-3 py-2 text-sm font-medium text-[var(--text-on-accent)]"
						>
							Create + copy link
						</button>
					</div>
					{invites?.map((inv) => (
						<div key={inv._id} className="flex items-center gap-3 text-xs">
							<span className="flex-1 truncate">
								{window.location.origin}/invite/{inv.token} ({inv.role})
							</span>
							<button
								type="button"
								onClick={() =>
									revokeInvite({ inviteId: inv._id as Id<"gameInvites"> })
								}
								className="text-[var(--text-muted)] hover:text-red-500"
							>
								Revoke
							</button>
						</div>
					))}
				</section>
			)}

			{isOwner && (
				<section className="flex flex-col gap-2">
					<h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
						Game
					</h2>
					<input
						value={name}
						onChange={(e) => setName(e.target.value)}
						aria-label="Game name"
						className="rounded-md border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-sm"
					/>
					<input
						value={description}
						onChange={(e) => setDescription(e.target.value)}
						placeholder="Description…"
						aria-label="Game description"
						className="rounded-md border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-2 text-sm"
					/>
					<div className="flex gap-2">
						<button
							type="button"
							onClick={() =>
								rename({ gameId, name: name.trim(), description }).catch(
									() => {},
								)
							}
							disabled={!name.trim()}
							className="rounded-lg bg-[var(--orange-500)] px-3 py-2 text-sm font-medium text-[var(--text-on-accent)] disabled:opacity-50"
						>
							Save game
						</button>
						<button
							type="button"
							onClick={async () => {
								if (!confirm(`Delete "${game.name}" and all its factories?`))
									return;
								await removeGame({ gameId });
								select(null);
								navigate({ to: "/games" });
							}}
							className="rounded-lg px-3 py-2 text-sm text-red-500"
						>
							Delete game
						</button>
					</div>
				</section>
			)}
		</main>
	);
}
