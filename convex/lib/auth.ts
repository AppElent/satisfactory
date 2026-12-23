import { ConvexError } from "convex/values";
import type { AccountErrorCode } from "../../src/lib/accountMessages";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export async function requireUserId(
	ctx: QueryCtx | MutationCtx,
): Promise<string> {
	const identity = await ctx.auth.getUserIdentity();
	if (!identity) throw new Error("Not authenticated");
	return identity.subject;
}

export async function requirePortalUser(ctx: QueryCtx): Promise<string> {
	const identity = await ctx.auth.getUserIdentity();
	if (!identity) throw new ConvexError({ code: "signInRequired" satisfies AccountErrorCode });
	return identity.subject;
}
