// Makes an existing person an admin (R42). Works on any Supabase project
// whose URL and secret key are in the environment, so the board can recover
// the admin role without the website. See docs/deploy.md, "Admins".

import { createClient } from "@supabase/supabase-js";
import { grantAdmin, grantFailed, grantMessage, normaliseGrantEmail } from "../lib/admin-grant.ts";

async function main(): Promise<void> {
  const email = normaliseGrantEmail(process.argv[2]);
  if (!email) {
    console.error("Usage: npm run admin:grant -- <email>");
    process.exit(1);
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are needed.");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  console.log(`Project: ${new URL(url).host}`);
  const result = await grantAdmin(supabase, email);
  console.log(grantMessage(result, email));
  if (grantFailed(result)) {
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "admin:grant failed.");
  process.exit(1);
});
