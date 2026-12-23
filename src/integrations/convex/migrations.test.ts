import { expect, expectTypeOf, it } from "vitest";
import type { api } from "#convex/_generated/api";
import { migrateToGames, stripLegacyUserId } from "#convex/legacyGameMigration";

it("keeps one-shot migrations out of the client API", () => {
	expectTypeOf<typeof api>().not.toHaveProperty("migrations");
	expectTypeOf<typeof api>().not.toHaveProperty("legacyGameMigration");
	for (const migration of [migrateToGames, stripLegacyUserId]) {
		expect(migration.isInternal).toBe(true);
		expect(migration).not.toHaveProperty("isPublic");
	}
});
