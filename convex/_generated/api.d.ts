/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accountPortal from "../accountPortal.js";
import type * as factories from "../factories.js";
import type * as games from "../games.js";
import type * as legacyGameMigration from "../legacyGameMigration.js";
import type * as lib_account from "../lib/account.js";
import type * as lib_auth from "../lib/auth.js";
import type * as transports from "../transports.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accountPortal: typeof accountPortal;
  factories: typeof factories;
  games: typeof games;
  legacyGameMigration: typeof legacyGameMigration;
  "lib/account": typeof lib_account;
  "lib/auth": typeof lib_auth;
  transports: typeof transports;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
