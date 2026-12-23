// Stable codes for account portal clients. Only the code and its parameters
// cross the API boundary. Do not send internal exception text to the caller.
export const accountMessages = {
	serverErrors: {
		signInRequired: "Sign in again to access your account data.",
		accountChanged:
			"Your signed-in account changed. Check the account and try again.",
		invalidCursor: "This export cannot continue. Start a new download.",
		manyOwnedGames:
			"You own more than {limit} games. Contact support to review your games before deleting your data.",
		sharedGameOwner:
			"We could not confirm that you are the only member of every game you own. Review the members of each game and contact support before deleting shared data.",
	},
};

export type Messages = typeof accountMessages;
export type AccountErrorCode = keyof Messages["serverErrors"];
