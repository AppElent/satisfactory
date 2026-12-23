import type { Doc, TableNames } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

// Shared contributions belong to the game. Remove attribution when a person
// leaves, and delete game contents only for a sole owner.
function registry(ctx: QueryCtx, subject: string) {
	return {
		games: ctx.db
			.query("games")
			.withIndex("by_owner", (q) => q.eq("ownerId", subject)),
		gameMembers: ctx.db
			.query("gameMembers")
			.withIndex("by_user", (q) => q.eq("userId", subject)),
		gameInvites: ctx.db
			.query("gameInvites")
			.withIndex("by_creator", (q) => q.eq("createdBy", subject)),
		factories: ctx.db
			.query("factories")
			.withIndex("by_creator", (q) => q.eq("createdBy", subject)),
		transports: ctx.db
			.query("transports")
			.withIndex("by_creator", (q) => q.eq("createdBy", subject)),
	} satisfies Record<TableNames, unknown>;
}

export async function summarize(ctx: QueryCtx, subject: string) {
	const sources = registry(ctx, subject);
	const counts = [];
	let found = false;
	for (const key of Object.keys(sources) as TableNames[]) {
		const rows = await sources[key].take(2);
		if (rows.length) found = true;
		counts.push({ key, count: rows.length, more: rows.length === 2 });
	}
	return found ? { contract: 1, lastActiveAt: null, counts } : null;
}

export async function blocker(ctx: QueryCtx, subject: string) {
	// Keep the entire ownership preflight and each deletion batch in one transaction.
	// Bound the read even for maximum-sized game documents.
	const owned = await registry(ctx, subject).games.take(11);
	if (owned.length > 10)
		return { code: "manyOwnedGames", params: { limit: 10 } };
	for (const game of owned) {
		const members = await ctx.db
			.query("gameMembers")
			.withIndex("by_game", (q) => q.eq("gameId", game._id))
			.take(2);
		if (
			members.length > 1 ||
			members.some((m) => m.userId !== subject || m.role !== "owner")
		)
			return { code: "sharedGameOwner", params: {} };
	}
	return null;
}
function readStep(cursor: string | null, tables: TableNames[]) {
	if (cursor === null) return { index: 0, after: null };
	const parsed: unknown = JSON.parse(cursor);
	if (
		!Array.isArray(parsed) ||
		parsed.length !== 2 ||
		!Number.isInteger(parsed[0]) ||
		parsed[0] < 0 ||
		parsed[0] >= tables.length ||
		(parsed[1] !== null && typeof parsed[1] !== "string")
	) {
		throw new Error("Invalid export cursor");
	}
	return { index: Number(parsed[0]), after: parsed[1] as string | null };
}

function portable(doc: Doc<TableNames>) {
	return Object.fromEntries(
		Object.entries(doc).filter(
			([key]) =>
				!key.startsWith("_") &&
				!key.endsWith("Id") &&
				key !== "createdBy" &&
				key !== "token",
		),
	);
}

export async function exportData(
	ctx: QueryCtx,
	subject: string,
	cursor: string | null,
) {
	const result = { contract: 1, app: "satisfactory" };
	if (cursor === null && !(await summarize(ctx, subject)))
		return { ...result, tables: {}, next: null };
	const sources = registry(ctx, subject);
	const tables = Object.keys(sources) as TableNames[];
	const { index, after } = readStep(cursor, tables);
	const table = tables[index];
	const page = await sources[table].paginate({ cursor: after, numItems: 2 });
	const next = page.isDone
		? index + 1 < tables.length
			? JSON.stringify([index + 1, null])
			: null
		: JSON.stringify([index, page.continueCursor]);
	const entries = [];
	for (const doc of page.page) {
		if (!("gameId" in doc)) {
			entries.push(portable(doc));
			continue;
		}
		// A former editor must not see contributions edited after removal.
		const member = await ctx.db
			.query("gameMembers")
			.withIndex("by_game_user", (q) =>
				q.eq("gameId", doc.gameId).eq("userId", subject),
			)
			.unique();
		if (!member) continue;
		const game = await ctx.db.get(doc.gameId);
		if (game) entries.push({ ...portable(doc), game: game.name });
	}
	return { ...result, tables: { [table]: entries }, next };
}

export async function purge(ctx: MutationCtx, subject: string) {
	const sources = registry(ctx, subject);
	const game = await sources.games.first();
	if (game) {
		// Revoke outstanding invitations before a later batch touches the graph.
		for (const table of ["gameInvites", "transports", "factories"] as const) {
			const children = await ctx.db
				.query(table)
				.withIndex("by_game", (q) => q.eq("gameId", game._id))
				.take(2);
			if (!children.length) continue;
			for (const row of children) await ctx.db.delete(row._id);
			return { done: false };
		}
		const membership = await ctx.db
			.query("gameMembers")
			.withIndex("by_game_user", (q) =>
				q.eq("gameId", game._id).eq("userId", subject),
			)
			.unique();
		if (membership) await ctx.db.delete(membership._id);
		await ctx.db.delete(game._id);
		return { done: false };
	}
	const treatments = {
		games: "removed",
		gameMembers: "delete",
		gameInvites: "delete",
		factories: "unlink",
		transports: "unlink",
	} as const satisfies Record<TableNames, "removed" | "delete" | "unlink">;
	for (const key of Object.keys(treatments) as TableNames[]) {
		if (treatments[key] === "removed") continue;
		const rows = await sources[key].take(2);
		if (!rows.length) continue;
		for (const row of rows) {
			if (treatments[key] === "delete") await ctx.db.delete(row._id);
			else await ctx.db.patch(row._id, { createdBy: "deleted-account" });
		}
		return { done: false };
	}
	return { done: true };
}
