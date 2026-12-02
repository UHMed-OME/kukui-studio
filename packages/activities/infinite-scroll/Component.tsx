import { useEffect, useId, useState, useRef, useCallback } from "react";
import type { InfiniteScrollConfig } from "@kukui/schemas";
import type { ActivityProps } from "@kukui/core/types";
import { ActivityHeader } from "@kukui/core";
import { collection, onSnapshot, addDoc, query, orderBy, serverTimestamp, doc, updateDoc, limit, endAt, type Timestamp, startAfter, getDocsFromServer, type QueryDocumentSnapshot, type DocumentData } from "firebase/firestore";
import { db, auth, authenticate } from "./firebase.js";
import "./Component.css";
import { Replies } from "./Replies.js";

const postsRef = collection(db, "posts");
const PAGE_SIZE = 10;

type Posts = {
  id: string;
  text: string;
  authorId: string;
  createdAt: Timestamp | null;
  deleted?: boolean;
  deletedAt?: Timestamp | null;
}

export function Component({
  config,
  headingLevel = 1,
}: ActivityProps<InfiniteScrollConfig>) {
  const headingId = useId();

  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [feedBoundary, setFeedBoundary] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [posts, setPosts] = useState<Posts[]>([]);
  const [postText, setPostText] = useState("");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef(false);
  const pendingBoundaryRef = useRef<string | null>(null);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    async function connect() {
      try {
        await authenticate();

        if (cancelled) return;

        const postsQuery = feedBoundary
        ? query(
            postsRef,
            orderBy("createdAt", "desc"),
            endAt(feedBoundary)
          )
        : query(
            postsRef,
            orderBy("createdAt", "desc"),
            limit(PAGE_SIZE)
          );

        unsubscribe = onSnapshot(
          postsQuery,
          { includeMetadataChanges: true },
          (snapshot) => {
            const retrievedPosts: Posts[] = snapshot.docs.map((doc) => ({
              id: doc.id,
              text: doc.data().text,
              authorId: doc.data().authorId,
              createdAt: doc.data().createdAt,
              deleted: doc.data().deleted ?? false,
              deletedAt: doc.data().deletedAt ?? null,
            }));

            setPosts(retrievedPosts);
            if (
              pendingBoundaryRef.current !== null &&
              feedBoundary?.id === pendingBoundaryRef.current &&
              !snapshot.metadata.fromCache &&
              !snapshot.metadata.hasPendingWrites
            ) {
              pendingBoundaryRef.current = null;
              loadingMoreRef.current = false;
              setLoadingMore(false);
            }
            if (!feedBoundary && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
              const last = snapshot.docs[snapshot.docs.length - 1];

              setLastDoc(last ?? null);
              setHasMore(snapshot.docs.length === PAGE_SIZE);

              if (last) {
                setFeedBoundary(last);
              }
            }
            setConnected(!snapshot.metadata.fromCache);
            setError("");
          },
          (err) => {
            setConnected(false);
            setError(err.message);
            pendingBoundaryRef.current = null;
            loadingMoreRef.current = false;
            setLoadingMore(false);
          }
        );
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : String(err)
          );
        }
      }
    }

    void connect();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [feedBoundary]);

  async function submitPost() {
    const text = postText.trim();
    const user = auth.currentUser;

    if (!text || text.length > 2000 || !user || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      await addDoc(postsRef, {
        text: text,
        authorId: user.uid,
        createdAt: serverTimestamp(),
      });

      setPostText("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function deletePost(post: Posts) {
    const user = auth.currentUser;

    if (
      !user ||
      post.authorId !== user.uid ||
      post.deleted ||
      deletingPostId !== null
    ) return;

    if (!window.confirm("Are you sure you want to delete this post?")) {
      return;
    }

    setDeletingPostId(post.id);
    setError("");

    try {
      const postRef = doc(db, "posts", post.id);

      await updateDoc(postRef, {
        text: "",
        deleted: true,
        deletedAt: serverTimestamp(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeletingPostId(null);
    }
  }

  const loadMore = useCallback(async () => {
    if (
      !lastDoc ||
      !hasMore ||
      loadingMoreRef.current ||
      !connected
    ) return;

    loadingMoreRef.current = true;
    setLoadingMore(true);
    setError("");

    try {
      const nextQuery = query(
        postsRef,
        orderBy("createdAt", "desc"),
        startAfter(lastDoc),
        limit(PAGE_SIZE)
      );

      const snapshot = await getDocsFromServer(nextQuery);

      const last = snapshot.docs[snapshot.docs.length - 1];

      if (last) {
        pendingBoundaryRef.current = last.id;

        setLastDoc(last);
        setFeedBoundary(last);
      } else {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }

      setHasMore(snapshot.docs.length === PAGE_SIZE);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));

      pendingBoundaryRef.current = null;
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [lastDoc, hasMore, connected]);

  useEffect(() => {
    const sentinel = sentinelRef.current;

    if (
      !sentinel ||
      !hasMore ||
      !connected ||
      !lastDoc ||
      loadingMore ||
      error ||
      typeof IntersectionObserver === "undefined"
    ) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      {
        root: null,
        rootMargin: "0px 0px 200px 0px",
        threshold: 0,
      }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  }, [hasMore, connected, lastDoc, loadingMore, error, loadMore]);

  return (
    <div className="kukui-is">
      <article className="kukui-is__card" aria-labelledby={headingId}>
        <ActivityHeader
          title={config.title}
          titleId={headingId}
          headingLevel={headingLevel}
          variant={config.appearance?.header ?? "full"}
        />

        <p role="status">
          {connected ? "Connected to Firebase"
          : error ? "Firebase connection unavailable"
          : "Waiting for Firebase..."}
        </p>

        <div className="kukui-is__composer">
          <label htmlFor={`${headingId}-post`}>
            Create a post
          </label>

          <textarea 
            id={`${headingId}-post`}
            className="kukui-is__textarea"
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            placeholder="Share your thoughts"
            maxLength={2000}
            rows={4}
            disabled={!connected || submitting}
          />

          <button
            type="button"
            className="kukui-is__button"
            disabled={!connected || submitting || !postText.trim()}
            onClick={submitPost}
          >
            {submitting ? "Submitting..." : "Submit Post"}
          </button>
        </div>

        {error && (
          <p className="kukui-is__error" role="alert">
            {error}
          </p>
        )}

        <div className="kukui-is__feed">
          {connected && posts.length === 0 && (
            <p>No posts yet</p>
          )}

          {posts.map((post) => (
            <article key={post.id} className="kukui-is__post">
              <div className="kukui-is__post-header">
                <strong>
                  {post.authorId === auth.currentUser?.uid
                    ? "You"
                    : "Anonymous learner"}
                </strong>

                <div className="kukui-is__post-actions">
                  <span>
                    {post.createdAt
                      ? post.createdAt.toDate().toLocaleString()
                      : "Sending..."}
                  </span>

                  {post.authorId === auth.currentUser?.uid && !post.deleted && (
                    <button
                      type="button"
                      className="kukui-is__delete-button"
                      disabled={deletingPostId !== null || !connected}
                      onClick={() => deletePost(post)}
                    >
                      {deletingPostId === post.id ? "Deleting..." : "Delete"}
                    </button>
                  )}
                </div>
              </div>

              {post.deleted ? (
                <p className="kukui-is__deleted-text">
                  This post has been deleted.
                </p>
              ) : (
                <p className="kukui-is__post-text">
                  {post.text}
                </p>
              )}

              <Replies
                postId={post.id}
                postDeleted={post.deleted ?? false}
              />
            </article>
          ))}
        </div>

        {connected && posts.length > 0 && (
          <div className="kukui-is__pagination">
            {hasMore ? (
              <>
                <div
                  ref={sentinelRef}
                  className="kukui-is__sentinel"
                  aria-hidden="true"
                />

                <button
                  type="button"
                  className="kukui-is__button"
                  disabled={loadingMore || !lastDoc}
                  onClick={loadMore}
                >
                  {loadingMore ? "Loading..." : "Load More"}
                </button>
              </>
            ) : (
              <p role="status">
                You've reached the end of the feed.
              </p>
            )}
          </div>
        )}

      </article>
    </div>
  );
}

export default Component;
