import assert from "node:assert/strict";
import { test } from "node:test";
import { checkContinuity, ownership } from "./account-continuity.mjs";

function fixture() {
	const before = Object.fromEntries(
		Object.entries(ownership).map(([name, field]) => [
			name,
			[{ _id: name, [field]: "user_old" }],
		]),
	);
	before.gameMembers[0].role = "owner";
	for (const table of ["gameMembers", "gameInvites", "factories", "transports"])
		before[table][0].gameId = "games";
	before.factories.push({
		_id: "former",
		gameId: "games",
		createdBy: "deleted-account",
	});

	Object.assign(before.gameInvites[0], { role: "viewer", codeAlias: "code_1" });
	Object.assign(before.transports[0], {
		fromFactoryId: "factories",
		toFactoryId: "former",
	});
	const after = structuredClone(before);
	for (const [table, field] of Object.entries(ownership)) {
		for (const row of after[table])
			if (row[field] === "user_old") row[field] = "user_new";
	}
	return { before, after, verifiedPairs: [["user_old", "user_new"]] };
}
test("a complete one-to-one rehearsal preserves every table, membership and reserved identity", () => {
	const data = fixture();
	assert.equal(checkContinuity(data).subjects, 1);
	assert.equal(
		checkContinuity({
			...data,
			after: data.before,
			verifiedPairs: [["user_old", "user_old"]],
		}).subjects,
		1,
	);
});
test("rejects missing mappings, ambiguous destinations, chains and reserved identities", () => {
	for (const pairs of [
		[],
		[
			["user_old", "user_new"],
			["user_other", "user_new"],
		],
		[
			["user_old", "user_new"],
			["user_old", "user_next"],
		],
		[
			["user_old", "user_new"],
			["user_new", "user_next"],
		],
		[["user_old", "deleted-account"]],
	]) {
		assert.throws(() =>
			checkContinuity({ ...fixture(), verifiedPairs: pairs }),
		);
	}
});
test("rejects missing tables, lost, duplicate or altered rows and permission changes", () => {
	for (const mutate of [
		(data) => delete data.after.games,
		(data) => data.after.games.pop(),
		(data) => data.after.games.push(data.after.games[0]),
		(data) => (data.after.games[0]._id = "replaced"),
		(data) => (data.after.games[0][ownership.games] = "user_other"),
		(data) => (data.after.gameMembers[0].role = "editor"),
		(data) => (data.after.factories[1].createdBy = "user_new"),
		(data) => {
			for (const snap of [data.before, data.after]) snap.gameMembers = [];
		},
		(data) => {
			for (const snap of [data.before, data.after])
				snap.transports[0].userId = "legacy";
		},
	]) {
		const data = fixture();
		mutate(data);
		assert.throws(() => checkContinuity(data));
	}
});

test("stops on omissions, missing links and unchecked codes even when both projections agree", () => {
	for (const mutate of [
		(rows) => {
			for (const key of Object.keys(rows)) rows[key] = [];
		},

		(rows) => delete rows.gameInvites[0].role,
		(rows) => delete rows.gameInvites[0].codeAlias,
		(rows) => (rows.transports[0].toFactoryId = "missing"),
		(rows) => delete rows.transports[0].fromFactoryId,
	]) {
		const data = fixture();
		mutate(data.before);
		mutate(data.after);
		assert.throws(() => checkContinuity(data));
	}
	const empty = Object.fromEntries(
		Object.keys(ownership).map((key) => [key, []]),
	);
	assert.throws(() =>
		checkContinuity({ before: empty, after: empty, verifiedPairs: [] }),
	);
});
