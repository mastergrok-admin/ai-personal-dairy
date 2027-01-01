const KEY = "joinToken";

/** Remembers an invitation while the person signs in or signs up. */
export const rememberInvite = (token: string) => sessionStorage.setItem(KEY, token);
export const forgetInvite = () => sessionStorage.removeItem(KEY);

/** Where to go after signing in. */
export function afterSignIn(): string {
  const token = sessionStorage.getItem(KEY);
  return token ? `/join?token=${encodeURIComponent(token)}` : "/overview";
}
