import { ConvexError, type Infer, v } from "convex/values";
import type { AccountErrorCode } from "../../src/lib/accountMessages";
import type { Doc, Id, TableNames } from "../_generated/dataModel";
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

const children = ["gameInvites", "factories", "transports"] as const;
function inGame(
	ctx: QueryCtx,
	gameId: Id<"games">,
	key: (typeof children)[number],
) {
	return ctx.db.query(key).withIndex("by_game", (q) => q.eq("gameId", gameId));
}
export async function summarize(ctx: QueryCtx, subject: string) {
	const sources = registry(ctx, subject);
	const games = await sources.games.take(2);
	const members = await sources.gameMembers.take(1001);
	const counts = [
		{ key: "games", count: games.length, more: games.length === 2 },
		{
			key: "gameMembers",
			count: Math.min(1000, members.length),
			more: members.length > 1000,
		},
	];
	let found = !!(games.length || members.length);
	for (const key of children) {
		// Count a bounded sample of owned content, including former editors' rows.
		let count = 0;
		for (const game of games) {
			const rows = await inGame(ctx, game._id, key).take(2 - count);
			count += rows.length;
			if (count === 2) break;
		}
		const authored = await sources[key].first();
		if (authored) found = true;
		counts.push({
			key,
			count,
			more: count === 2 || games.length === 2 || !!authored,
		});
	}
	return found ? { contract: 1, lastActiveAt: null, counts } : null;
}

export const deletionBlockerResult = v.union(
	v.null(),
	v.object({
		code: v.literal("manyOwnedGames" satisfies AccountErrorCode),
		params: v.object({ limit: v.number() }),
	}),
	v.object({
		code: v.literal("sharedGameOwner" satisfies AccountErrorCode),
		params: v.object({}),
	}),
);

export async function blocker(
	ctx: QueryCtx,
	subject: string,
): Promise<Infer<typeof deletionBlockerResult>> {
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
			members.length !== 1 ||
			members.some((m) => m.userId !== subject || m.role !== "owner")
		)
			return { code: "sharedGameOwner", params: {} };
	}
	return null;
}
function readStep(cursor: string | null, tables: TableNames[]) {
	if (cursor === null) return { index: 0, after: null };
	let parsed: unknown;
	try {
		parsed = JSON.parse(cursor);
	} catch {
		throw new ConvexError({ code: "invalidCursor" satisfies AccountErrorCode });
	}
	if (
		!Array.isArray(parsed) ||
		parsed.length !== 2 ||
		!Number.isInteger(parsed[0]) ||
		parsed[0] < 0 ||
		parsed[0] >= tables.length ||
		(parsed[1] !== null && typeof parsed[1] !== "string")
	) {
		throw new ConvexError({ code: "invalidCursor" satisfies AccountErrorCode });
	}
	return { index: Number(parsed[0]), after: parsed[1] as string | null };
}

// These export-only references join related rows across pages without exposing
// database IDs, login subjects, share tokens or invite credentials.
async function reference(id: string) {
	const digest = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(id),
	);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
}
async function portable(doc: Doc<TableNames>) {
	const result: Record<string, unknown> = { ref: await reference(doc._id) };
	for (const [key, value] of Object.entries(doc)) {
		if (
			key.startsWith("_") ||
			["userId", "ownerId", "createdBy", "token", "shareToken"].includes(key)
		)
			continue;
		if (key.endsWith("Id") && typeof value === "string")
			result[`${key.slice(0, -2)}Ref`] = await reference(value);
		else result[key] = value;
	}
	return result;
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
	if (cursor?.startsWith("{")) {
		// Recheck the parent on every page. A cursor never confers access.
		let step: unknown;
		try {
			step = JSON.parse(cursor);
		} catch {
			throw new ConvexError({ code: "invalidCursor" satisfies AccountErrorCode });
		}
		if (
			!step ||
			typeof step !== "object" ||
			!("game" in step) ||
			typeof step.game !== "string" ||
			!("child" in step) ||
			typeof step.child !== "number" ||
			!Number.isInteger(step.child) ||
			step.child < 0 ||
			step.child >= children.length ||
			!("after" in step) ||
			(step.after !== null && typeof step.after !== "string") ||
			!("resume" in step) ||
			(step.resume !== null && typeof step.resume !== "string")
		)
			throw new ConvexError({ code: "invalidCursor" satisfies AccountErrorCode });
		const id = ctx.db.normalizeId("games", step.game);
		const game = id ? await ctx.db.get(id) : null;
		if (!game || game.ownerId !== subject)
			throw new ConvexError({ code: "invalidCursor" satisfies AccountErrorCode });
		const key = children[step.child];
		const page = await inGame(ctx, game._id, key).paginate({
			cursor: step.after,
			numItems: 2,
		});
		const nextChild = page.isDone ? step.child + 1 : step.child;
		const next =
			nextChild === children.length
				? JSON.stringify(step.resume === null ? [1, null] : [0, step.resume])
				: JSON.stringify({
						game: game._id,
						child: nextChild,
						after: page.isDone ? null : page.continueCursor,
						resume: step.resume,
					});
		return {
			...result,
			tables: { [key]: await Promise.all(page.page.map(portable)) },
			next,
		};
	}
	const { index, after } = readStep(cursor, tables);
	if (index === 0) {
		const page = await sources.games.paginate({ cursor: after, numItems: 1 });
		const game = page.page[0];
		return {
			...result,
			tables: { games: await Promise.all(page.page.map(portable)) },
			next: game
				? JSON.stringify({
						game: game._id,
						child: 0,
						after: null,
						resume: page.isDone ? null : page.continueCursor,
					})
				: JSON.stringify([1, null]),
		};
	}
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
			entries.push(await portable(doc));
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
		if (game && (table === "gameMembers" || game.ownerId !== subject))
			entries.push({ ...(await portable(doc)), game: game.name });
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
