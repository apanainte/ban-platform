import { connection } from "next/server";
import { Suspense } from "react";
import { formatUtcDateTime } from "@/lib/messages";
import { loadPosts, postBodyMax, postTitleMax, whatsappText } from "@/lib/posts";
import { requireAdminPage } from "@/lib/require-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { deletePostAction, publishPostAction } from "./actions";
import { CopyButton } from "./copy-button";

// Posts from the board (R46): active members see them on their home page.
type Params = { error?: string; saved?: string };

export default function PostsPage({ searchParams }: { searchParams: Promise<Params> }) {
  return (
    <main>
      <h1>Posts</h1>
      <p>Board updates. Active members see them on their home page.</p>
      <Suspense fallback={<p>Loading the posts…</p>}>
        <Posts searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Posts({ searchParams }: { searchParams: Promise<Params> }) {
  await connection();
  await requireAdminPage();
  const params = await searchParams;
  const posts = await loadPosts(await createSupabaseServerClient());

  return (
    <>
      {params.error === "post" ? (
        <p className="error" role="alert">
          A post needs a title of up to {postTitleMax} characters and a message of up to {postBodyMax}.
        </p>
      ) : null}
      {params.error === "publish" || params.error === "delete" ? (
        <p className="error" role="alert">
          That did not work. Try again in a moment.
        </p>
      ) : null}
      {params.saved === "published" ? (
        <p className="notice" role="status">
          Published. Members see it on their home page now.
        </p>
      ) : null}
      {params.saved === "deleted" ? (
        <p className="notice" role="status">
          The post is taken down.
        </p>
      ) : null}

      <form action={publishPostAction}>
        <h2>New post</h2>
        <label>
          Title
          <input name="title" type="text" maxLength={postTitleMax} required />
        </label>
        <label>
          Message
          <textarea name="body" rows={6} maxLength={postBodyMax} required />
        </label>
        <p className="muted">
          It goes to the members area only. To share it in the WhatsApp community, copy it after publishing and paste
          it into the announcements: WhatsApp lets no software post there.
        </p>
        <p>
          <button type="submit">Publish</button>
        </p>
      </form>

      <h2>Published</h2>
      {posts.length === 0 ? <p>No posts yet.</p> : null}
      <ul className="posts" role="list">
        {posts.map((post) => (
          <li key={post.id} id={`post-${post.id}`}>
            <article aria-labelledby={`post-title-${post.id}`}>
              <h3 id={`post-title-${post.id}`}>{post.title}</h3>
              <p className="muted">{formatUtcDateTime(new Date(post.publishedAt))} UTC</p>
              <p className="post-body">{post.body}</p>
              <p>
                <CopyButton text={whatsappText(post)} label={`Copy "${post.title}" for WhatsApp`} />
              </p>
              <details>
                <summary>Take it down</summary>
                <form action={deletePostAction}>
                  <input type="hidden" name="postId" value={post.id} />
                  <p>Members no longer see it. The audit log keeps its title.</p>
                  <button type="submit" className="danger">
                    Take down &ldquo;{post.title}&rdquo;
                  </button>
                </form>
              </details>
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
