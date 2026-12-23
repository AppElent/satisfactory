/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob<Record<string, unknown>>([
	"./**/*.ts",
	"!./**/*.test.ts",
]);

test("signed-out clients can only preview an invitation", async () => {
	const guest = convexTest(schema, modules);
	const owner = guest.withIdentity({ subject: "owner" });
	const gameId = await owner.mutation(api.games.create, { name: "Test" });
	const factory = {
		gameId,
		name: "Iron",
		status: "planned" as const,
		production: {
			source: "manual" as const,
			inputs: [],
			outputs: [],
			machines: [],
		},
	};
	const id = await owner.mutation(api.factories.create, factory);
	const transport = {
		gameId,
		fromFactoryId: id,
		toFactoryId: await owner.mutation(api.factories.create, {
			...factory,
			name: "Steel",
		}),
		item: "iron",
		rate: 1,
		mode: "belt" as const,
	};
	const route = await owner.mutation(api.transports.create, transport);
	const invite = { gameId, role: "viewer" as const };
	const token = await owner.mutation(api.games.createInvite, invite);
	const [created] = await owner.query(api.games.listInvites, { gameId });
	const member = { gameId, userId: "member" };
	await guest
		.withIdentity({ subject: member.userId })
		.mutation(api.games.acceptInvite, { token });

	// Use existing records so missing IDs cannot masquerade as access checks.
	const checks = {
		"games.listMine": () => guest.query(api.games.listMine, {}),
		"games.get": () => guest.query(api.games.get, { gameId }),
		"games.create": () => guest.mutation(api.games.create, { name: "New" }),
		"games.rename": () =>
			guest.mutation(api.games.rename, { gameId, name: "New" }),
		"games.remove": () => guest.mutation(api.games.remove, { gameId }),
		"games.members": () => guest.query(api.games.members, { gameId }),
		"games.setRole": () =>
			guest.mutation(api.games.setRole, { ...member, role: "editor" }),
		"games.removeMember": () => guest.mutation(api.games.removeMember, member),
		"games.createInvite": () => guest.mutation(api.games.createInvite, invite),
		"games.listInvites": () => guest.query(api.games.listInvites, { gameId }),
		"games.revokeInvite": () =>
			guest.mutation(api.games.revokeInvite, { inviteId: created._id }),
		"games.acceptInvite": () =>
			guest.mutation(api.games.acceptInvite, { token }),
		"factories.list": () => guest.query(api.factories.list, { gameId }),
		"factories.create": () => guest.mutation(api.factories.create, factory),
		"factories.update": () =>
			guest.mutation(api.factories.update, { id, name: "New" }),
		"factories.remove": () => guest.mutation(api.factories.remove, { id }),
		"transports.list": () => guest.query(api.transports.list, { gameId }),
		"transports.create": () => guest.mutation(api.transports.create, transport),
		"transports.update": () =>
			guest.mutation(api.transports.update, { id: route, rate: 2 }),
		"transports.remove": () =>
			guest.mutation(api.transports.remove, { id: route }),
		"accountPortal.summary": () => guest.query(api.accountPortal.summary, {}),
		"accountPortal.exportPage": () =>
			guest.query(api.accountPortal.exportPage, { cursor: null }),
		"accountPortal.deletionBlocker": () =>
			guest.query(api.accountPortal.deletionBlocker, {}),
		"accountPortal.deleteAppData": () =>
			guest.mutation(api.accountPortal.deleteAppData, {
				expectedSubject: "owner",
			}),
	};
	for (const [name, call] of Object.entries(checks)) {
		await expect(call(), name).rejects.toThrow(
			name.startsWith("accountPortal.")
				? "signInRequired"
				: "Not authenticated",
		);
	}

	// A direct factory lookup hides inaccessible records as missing.
	expect(await owner.query(api.factories.get, { id })).toMatchObject({
		gameId,
	});
	expect(await guest.query(api.factories.get, { id })).toBeNull();
	// The join screen shows the game name and offered role before login.
	expect(await guest.query(api.games.inviteInfo, { token })).toEqual({
		gameName: "Test",
		gameId,
		role: "viewer",
	});

	// Include new modules even when generated client types have not been refreshed.
	const exported: string[] = [];
	for (const [path, load] of Object.entries(modules)) {
		if (path.startsWith("./_generated/") || path.endsWith(".d.ts")) continue;
		for (const [key, fn] of Object.entries(await load())) {
			if (typeof fn === "function" && "isPublic" in fn && fn.isPublic) {
				exported.push(`${path.slice(2, -3)}.${key}`);
			}
		}
	}
	expect(exported.sort()).toEqual(
		[...Object.keys(checks), "factories.get", "games.inviteInfo"].sort(),
	);
});
