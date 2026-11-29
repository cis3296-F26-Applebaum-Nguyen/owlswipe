import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { isAllowedEmail } from "@/lib/auth/email-domains";
import { requiresSignIn, safeNextPath } from "@/lib/auth/routes";
import { getPublicEnv } from "@/lib/env/public";

export async function updateSession(request: NextRequest) {
  const env = getPublicEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  // Do not remove this call: it refreshes an expired auth token when needed.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims.sub) && isAllowedEmail(data?.claims.email);
  const { pathname, search } = request.nextUrl;

  if (!signedIn && requiresSignIn(pathname)) {
    return redirectKeepingCookies(request, response, "/login", `?next=${encodeURIComponent(pathname + search)}`);
  }
  if (signedIn && pathname === "/login") {
    return redirectKeepingCookies(request, response, safeNextPath(request.nextUrl.searchParams.get("next")));
  }

  return response;
}

/** Redirects while keeping any refreshed session cookies Supabase just set. */
function redirectKeepingCookies(request: NextRequest, response: NextResponse, pathname: string, search = "") {
  const url = request.nextUrl.clone();
  const [path, query] = pathname.split("?");
  url.pathname = path;
  url.search = search || (query ? `?${query}` : "");
  const redirect = NextResponse.redirect(url);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
