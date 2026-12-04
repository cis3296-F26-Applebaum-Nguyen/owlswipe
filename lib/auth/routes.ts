/** Pages that need a signed-in student. Home and the marketplace stay public. */
export const SIGN_IN_REQUIRED_PATHS = ["/orders", "/balance", "/listings/new", "/checkout", "/payments"] as const;

export function requiresSignIn(pathname: string) {
  return SIGN_IN_REQUIRED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Where to go after signing in. Only paths on this site are allowed, so a crafted
 * ?next= link can't send someone to another website.
 */
export function safeNextPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/";
  }
  return value === "/login" || value.startsWith("/login?") ? "/" : value;
}
