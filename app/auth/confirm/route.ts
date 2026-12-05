import { type EmailOtpType } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { pageFor } from "@/lib/person-state";
import { readPersonState } from "@/lib/read-person-state";
import { createSecretClient } from "@/lib/supabase-secret";

// The session cookie has to be written onto this redirect. A separate
// NextResponse would drop the cookies set during verifyOtp.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  // A relative Location keeps the browser on the host it used (127.0.0.1 or
  // localhost). An absolute URL from request.url can switch hosts and drop the cookie.
  const response = NextResponse.redirect(new URL("/sign-in?error=1", url));
  response.headers.set("Location", "/sign-in?error=1");

  if (!tokenHash || !isEmailOtpType(type)) {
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

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return value === "magiclink" || value === "email";
}
