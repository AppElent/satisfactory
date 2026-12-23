import { isDeepStrictEqual } from "node:util";

// Only handle projections from the isolated rehearsal. Never request a
// credential, connect to a backend, print an identifier or apply a mapping.
export const ownership = {
	games: "ownerId",
	gameMembers: "userId",
	gameInvites: "createdBy",
	factories: "createdBy",
	transports: "createdBy",
};

function requireValid(value) {
	if (!value) throw new Error("Account continuity check failed");
}
function subjectId(value) {
	requireValid(typeof value === "string" && /^user_[a-zA-Z0-9]+$/.test(value));
	return value;
}
function index(rows) {
	requireValid(Array.isArray(rows));
	const result = new Map();
	for (const row of rows) {
		requireValid(
			typeof row._id === "string" && row._id.length > 0 && !result.has(row._id),
		);
		result.set(row._id, row);
	}
	return result;
}

export function checkContinuity({ before, after, verifiedPairs }) {
	const mapping = new Map();
	const targets = new Set();
	requireValid(Array.isArray(verifiedPairs));
	for (const pair of verifiedPairs) {
		requireValid(Array.isArray(pair) && pair.length === 2);
		const [from, to] = pair.map(subjectId);
		requireValid(!mapping.has(from) && !targets.has(to));
		mapping.set(from, to);
		targets.add(to);
	}
	// Reject chains, swaps and mappings onto another existing subject.
	for (const [from, to] of mapping)
		requireValid(from === to || !mapping.has(to));
	const tables = Object.keys(ownership).sort();
	for (const snapshot of [before, after]) {
		requireValid(isDeepStrictEqual(Object.keys(snapshot).sort(), tables));
	}
	let checked = 0;
	const seen = new Set();
	for (const [table, field] of Object.entries(ownership)) {
		const source = index(before[table]);
		const result = index(after[table]);
		requireValid(source.size === result.size);
		for (const [id, row] of source) {
			const from = row[field];
			let to = from;
			if (!(field === "createdBy" && from === "deleted-account")) {
				subjectId(from);
				requireValid(mapping.has(from));
				seen.add(from);
				to = mapping.get(from);
			}
			requireValid(isDeepStrictEqual(result.get(id), { ...row, [field]: to }));
			checked++;
		}
	}
	requireValid(checked > 0 && seen.size === mapping.size);
	const codes = new Set();
	function uniqueCode(row) {
		requireValid(
			typeof row.codeAlias === "string" &&
				/^code_[a-zA-Z0-9]+$/.test(row.codeAlias),
		);
		requireValid(!codes.has(row.codeAlias));
		codes.add(row.codeAlias);
	}
	for (const table of tables)
		for (const row of after[table]) {
			requireValid(!("token" in row) && !("shareToken" in row));
		}

	const owners = new Map(after.games.map((game) => [game._id, game.ownerId]));
	const ownerSeats = new Set();
	const memberships = new Set();
	for (const row of after.gameMembers) {
		const key = JSON.stringify([row.gameId, row.userId]);
		requireValid(owners.has(row.gameId) && !memberships.has(key));
		memberships.add(key);
		requireValid(["owner", "editor", "viewer"].includes(row.role));
		if (row.role === "owner") {
			requireValid(owners.get(row.gameId) === row.userId);
			ownerSeats.add(row.gameId);
		}
	}
	requireValid(ownerSeats.size === owners.size);
	for (const table of ["gameInvites", "factories", "transports"]) {
		for (const row of after[table])
			requireValid(owners.has(row.gameId) && !("userId" in row));
	}

	for (const invite of after.gameInvites) {
		requireValid(["editor", "viewer"].includes(invite.role));
		uniqueCode(invite);
	}
	const factories = index(after.factories);
	for (const row of after.transports) {
		for (const endpoint of [row.fromFactoryId, row.toFactoryId]) {
			requireValid(factories.get(endpoint)?.gameId === row.gameId);
		}
	}
	return { checked, subjects: seen.size };
}
