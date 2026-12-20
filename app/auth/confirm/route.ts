import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { pageFor } from "@/lib/person-state";
import { readPersonState } from "@/lib/read-person-state";
import { createSecretClient } from "@/lib/supabase-secret";

// R45: opening a sign-in link never signs in, so a mail scanner that opens
// it uses up neither the link nor the code. A link from an older email
// lands here and is sent on to the page with the "Sign in" button.
export function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash") ?? "";
  // A relative Location keeps the browser on the host it used (127.0.0.1 or
  // localhost). An absolute URL from request.url can switch hosts and drop the cookie.
  const target = `/sign-in/confirm?token_hash=${encodeURIComponent(tokenHash)}`;
  const response = NextResponse.redirect(new URL(target, url));
  response.headers.set("Location", target);
  return response;
}

// The "Sign in" button posts here. The session cookie has to be written
// onto this redirect. A separate NextResponse would drop the cookies set
// during verifyOtp. 303 turns the form post into a plain page load.
export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const form = await request.formData();
  const tokenHash = String(form.get("token_hash") ?? "");
  const type = "magiclink";
  const response = NextResponse.redirect(new URL("/sign-in?error=1", url), 303);
  response.headers.set("Location", "/sign-in?error=1");

  if (!tokenHash || !sameSite(request)) {
    return response;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        const secure = url.protocol === "https:";
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, { ...options, secure });
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  });
  if (error) {
    return response;
  }

  const session = await readPersonState(supabase, createSecretClient());
  if (!session.signedIn) {
    await supabase.auth.signOut();
    response.headers.set("Location", "/sign-in?error=1");
    return response;
  }

  response.headers.set("Location", session.isAdmin ? "/admin" : pageFor(session));
  return response;
}

// A form on another site must not sign someone in with its own link. Like
// Next.js does for server actions, the Origin header must name this host.
function sameSite(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
