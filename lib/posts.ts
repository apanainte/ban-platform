import type { SupabaseClient } from "@supabase/supabase-js";

// Posts from the board (R46). Admins publish and take down through the
// admin_ functions, which check the role and write the audit log; active
// members and admins read them (row-level security).

export const postTitleMax = 120;
export const postBodyMax = 4000;
export const homePostCount = 5;

export type Post = {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
};

export type PostInput = { title: string; body: string };

// Browsers send a textarea's line breaks as CRLF but count each one as a
// single character against maxLength, so breaks become "\n" before the
// length is measured; otherwise a post near the limit would be refused.
function normaliseLineBreaks(value: string): string {
  return value.replace(/\r\n?/g, "\n");
}

export function validatePost(input: PostInput): PostInput | null {
  const title = normaliseLineBreaks(input.title).trim();
  const body = normaliseLineBreaks(input.body).trim();
  if (title.length === 0 || title.length > postTitleMax || body.length === 0 || body.length > postBodyMax) {
    return null;
  }
  return { title, body };
}

export async function loadPosts(client: SupabaseClient, limit?: number): Promise<Post[]> {
  let query = client
    .from("posts")
    .select("id, title, body, published_at")
    .order("published_at", { ascending: false })
    .order("id", { ascending: false });
  if (limit !== undefined) {
    query = query.limit(limit);
  }
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    publishedAt: row.published_at,
  }));
}

export async function publishPost(client: SupabaseClient, input: PostInput): Promise<string> {
  const post = validatePost(input);
  if (!post) {
    throw new Error("invalid post");
  }
  const { data, error } = await client.rpc("admin_publish_post", { p_title: post.title, p_body: post.body });
  if (error) {
    throw error;
  }
  return data as string;
}

export async function deletePost(client: SupabaseClient, postId: string): Promise<void> {
  const { error } = await client.rpc("admin_delete_post", { p_post_id: postId });
  if (error) {
    throw error;
  }
}

// The text an admin pastes into the WhatsApp community's announcements,
// which no software can post to (R46).
export function whatsappText(post: Pick<Post, "title" | "body">): string {
  return `*${post.title}*\n\n${post.body}`;
}
