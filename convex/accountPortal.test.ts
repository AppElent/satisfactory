/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { accountMessages } from "../src/lib/accountMessages";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const portal = api.accountPortal;
const subject = "owner-example";
const expectedSubject = subject;
const empty = {
	source: "manual" as const,
	inputs: [],
	outputs: [],
	machines: [],
};
function setup() {
	const t = convexTest(schema, modules);
	return {
		t,
		user: t.withIdentity({ subject }),
		other: t.withIdentity({ subject: "second-person" }),
	};
}

test("portal access needs a session and a never-used account creates no records", async () => {
	const { t, user } = setup();
	await expect(t.query(portal.summary, {})).rejects.toThrow("signInRequired");
	expect(await user.query(portal.summary, {})).toBeNull();
	expect(await user.query(portal.exportPage, { cursor: null })).toEqual({
		contract: 1,
		app: "satisfactory",
		tables: {},
		next: null,
	});
	expect(await user.query(portal.deletionBlocker, {})).toBeNull();
	expect(
		await user.mutation(portal.deleteAppData, { expectedSubject }),
	).toEqual({ done: true });
	expect(await user.query(portal.summary, {})).toBeNull();
	await expect(
		user.query(portal.exportPage, { cursor: "[-1,null]" }),
	).rejects.toThrow("invalidCursor");
});

test("export paginates without identities or tokens and deleting a solo game spares other accounts", async () => {
	const { user, other } = setup();
	const gameId = await user.mutation(api.games.create, { name: "Own" });
	const token = await user.mutation(api.games.createInvite, {
		gameId,
		role: "viewer",
	});
	await other.mutation(api.games.create, { name: "Other game" });
	for (let i = 0; i < 5; i++)
		await user.mutation(api.factories.create, {
			gameId,
			name: `Factory ${i}`,
			status: "planned",
			production: empty,
		});
	expect((await user.query(portal.summary, {}))?.counts).toContainEqual({
		key: "factories",
		count: 2,
		more: true,
	});
	const rows: Record<string, unknown[]> = {};
	let cursor: string | null = null;
	for (let i = 0; i < 20; i++) {
		const page: {
			app: string;
			tables: Record<string, unknown[]>;
			next: string | null;
		} = await user.query(portal.exportPage, { cursor });
		expect(page.app).toBe("satisfactory");
		expect(JSON.stringify(page.tables)).not.toMatch(
			/Other game|createdBy|owner-example|_id|gameId|token/,
		);
		expect(JSON.stringify(page.tables)).not.toContain(token);
		for (const [table, docs] of Object.entries(page.tables)) {
			rows[table] ??= [];
			rows[table].push(...docs);
		}
		cursor = page.next;
		if (cursor === null) break;
	}
	expect(cursor).toBeNull();
	expect(rows.factories).toHaveLength(5);
	expect(rows.games).toHaveLength(1);
	await expect(
		other.mutation(portal.deleteAppData, { expectedSubject }),
	).rejects.toThrow("accountChanged");
	expect(
		await user.mutation(portal.deleteAppData, { expectedSubject }),
	).toEqual({ done: false });
	expect(await other.query(api.games.inviteInfo, { token })).toBeNull();
	let done = false;
	for (let i = 0; i < 20 && !done; i++)
		({ done } = await user.mutation(portal.deleteAppData, { expectedSubject }));
	expect(done).toBe(true);
	expect(await user.query(portal.summary, {})).toBeNull();
	expect(await other.query(api.games.listMine, {})).toHaveLength(1);
});

test("a shared owner is blocked before any game changes, an editor leaves shared content intact", async () => {
	const { user, other } = setup();
	await user.mutation(api.games.create, { name: "Solo" });
	const gameId = await user.mutation(api.games.create, { name: "Shared" });
	const token = await user.mutation(api.games.createInvite, {
		gameId,
		role: "editor",
	});
	await other.mutation(api.games.acceptInvite, { token });
	const id = await other.mutation(api.factories.create, {
		gameId,
		name: "Shared project",
		status: "planned",
		production: empty,
	});
	const reason = await user.query(portal.deletionBlocker, {});
	expect(reason).toEqual({ code: "sharedGameOwner", params: {} });
	expect(reason && accountMessages.serverErrors[reason.code]).toBeTruthy();
	await expect(
		user.mutation(portal.deleteAppData, { expectedSubject }),
	).rejects.toThrow("sharedGameOwner");
	expect(await user.query(api.games.listMine, {})).toHaveLength(2);
	for (let i = 0; i < 5; i++)
		if (
			(
				await other.mutation(portal.deleteAppData, {
					expectedSubject: "second-person",
				})
			).done
		)
			break;
	expect(await other.query(portal.summary, {})).toBeNull();
	expect(await other.query(api.factories.get, { id })).toBeNull();
	expect(await user.query(api.factories.get, { id })).toMatchObject({
		name: "Shared project",
		createdBy: "deleted-account",
	});
	expect(await user.query(portal.deletionBlocker, {})).toBeNull();
});

test("owners can export a former editor's contributions and transport endpoints, while former editors cannot", async () => {
	const { user, other } = setup();
	const gameId = await user.mutation(api.games.create, { name: "Single" });
	const token = await user.mutation(api.games.createInvite, {
		gameId,
		role: "editor",
	});
	await other.mutation(api.games.acceptInvite, { token });
	const fromFactoryId = await other.mutation(api.factories.create, {
		gameId,
		name: "Editor factory",
		status: "planned",
		production: empty,
	});
	const toFactoryId = await user.mutation(api.factories.create, {
		gameId,
		name: "My factory",
		status: "planned",
		production: empty,
	});
	await other.mutation(api.transports.create, {
		gameId,
		fromFactoryId,
		toFactoryId,
		item: "iron",
		rate: 10,
		mode: "belt",
	});
	await user.mutation(api.games.removeMember, {
		gameId,
		userId: "second-person",
	});
	const first = await user.query(portal.exportPage, { cursor: null });
	await expect(
		other.query(portal.exportPage, { cursor: first.next }),
	).rejects.toThrow("invalidCursor");
	expect((await user.query(portal.summary, {}))?.counts).toContainEqual({
		key: "factories",
		count: 2,
		more: true,
	});
	const drain = async (caller: typeof user) => {
		const rows: Record<string, Record<string, unknown>[]> = {};
		let cursor: string | null = null;
		for (let i = 0; i < 20; i++) {
			const page: { tables: typeof rows; next: string | null } =
				await caller.query(portal.exportPage, { cursor });
			for (const [key, docs] of Object.entries(page.tables)) {
				rows[key] ??= [];
				rows[key].push(...docs);
			}
			cursor = page.next;
			if (!cursor) break;
		}
		return rows;
	};
	const mine = await drain(user);
	expect(mine.factories).toHaveLength(2);
	expect(mine.transports).toHaveLength(1);
	expect(mine.transports[0]).toMatchObject({
		fromFactoryRef: mine.factories[0].ref,
		toFactoryRef: mine.factories[1].ref,
		gameRef: mine.games[0].ref,
	});
	expect(mine.factories[0].ref).toMatch(/^[a-f0-9]{64}$/);
	expect(JSON.stringify(mine)).not.toContain("second-person");
	expect(JSON.stringify(mine)).not.toContain(fromFactoryId);
	expect(JSON.stringify(await drain(other))).not.toContain("Editor factory");
});

test("the ownership limit blocks deletion before any game changes", async () => {
	const { user } = setup();
	for (let i = 0; i < 10; i++)
		await user.mutation(api.games.create, { name: String(i) });
	expect(await user.query(portal.deletionBlocker, {})).toBeNull();
	await user.mutation(api.games.create, { name: "One more" });
	const reason = await user.query(portal.deletionBlocker, {});
	expect(reason).toEqual({ code: "manyOwnedGames", params: { limit: 10 } });
	expect(reason && accountMessages.serverErrors[reason.code]).toContain("{limit}");
	await expect(
		user.mutation(portal.deleteAppData, { expectedSubject }),
	).rejects.toThrow("manyOwnedGames");
	expect(await user.query(api.games.listMine, {})).toHaveLength(11);
});

test("a missing owner membership does not authorize deletion", async () => {
	const { t, user } = setup();
	const gameId = await user.mutation(api.games.create, { name: "Keep" });
	await t.run(async (ctx) => {
		const seat = await ctx.db.query("gameMembers").unique();
		if (!seat) throw new Error("Missing test membership");
		await ctx.db.delete(seat._id);
	});
	expect(await user.query(portal.deletionBlocker, {})).toEqual({
		code: "sharedGameOwner",
		params: {},
	});
	await expect(
		user.mutation(portal.deleteAppData, { expectedSubject }),
	).rejects.toThrow("sharedGameOwner");
	expect(await t.run((ctx) => ctx.db.get(gameId))).toMatchObject({ name: "Keep" });
});
