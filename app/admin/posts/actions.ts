"use server";

import { redirect } from "next/navigation";
import { isPersonId } from "@/lib/admin-membership";
import { deletePost, publishPost, validatePost } from "@/lib/posts";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const postsPath = "/admin/posts";

export async function publishPostAction(formData: FormData) {
  await requireAdminPage();
  const post = validatePost({
    title: String(formData.get("title") ?? ""),
    body: String(formData.get("body") ?? ""),
  });
  if (!post) {
    redirect(`${postsPath}?error=post`);
  }
  let id: string;
  try {
    id = await publishPost(await createSupabaseServerClient(), post);
  } catch (error) {
    console.error("publish post failed", error instanceof Error ? error.message : "error");
    redirect(`${postsPath}?error=publish`);
  }
  redirect(`${postsPath}?saved=published#post-${id}`);
}

export async function deletePostAction(formData: FormData) {
  await requireAdminPage();
  const postId = String(formData.get("postId") ?? "");
  // Post ids are UUIDs, like person ids.
  if (!isPersonId(postId)) {
    redirect(`${postsPath}?error=delete`);
  }
  try {
    await deletePost(await createSupabaseServerClient(), postId);
  } catch (error) {
    console.error("delete post failed", error instanceof Error ? error.message : "error");
    redirect(`${postsPath}?error=delete`);
  }
  redirect(`${postsPath}?saved=deleted`);
}
