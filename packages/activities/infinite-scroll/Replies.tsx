import { useEffect, useId, useState } from "react";
import { collection, onSnapshot, addDoc, query, orderBy, serverTimestamp, doc, deleteDoc, type Timestamp, } from "firebase/firestore";
import { db, auth } from "./firebase.js";
import { ReplyIcon } from "./Icons.js";
import { Likes } from "./Likes.js";

type Reply = {
  id: string;
  text: string;
  authorId: string;
  createdAt: Timestamp | null;
};

type RepliesProps = {
  postId: string;
  postDeleted: boolean;
};

export function Replies({ postId, postDeleted }: RepliesProps) {
  const replyInputId = useId();

  const [expanded, setExpanded] = useState(false);
  const [replying, setReplying] = useState(false);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [replyText, setReplyText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [deletingReplyId, setDeletingReplyId] = useState<string | null>(null);

  const repliesRef = collection(db, "posts", postId, "replies");

  useEffect(() => {
    if (!expanded) return;

    setLoading(true);
    setError("");

    const repliesQuery = query(
        collection(db, "posts", postId, "replies"),
        orderBy("createdAt", "asc")
    );

    const unsubscribe = onSnapshot(
        repliesQuery,
        (snapshot) => {
        const retrievedReplies: Reply[] = snapshot.docs.map((doc) => ({
            id: doc.id,
            text: doc.data().text,
            authorId: doc.data().authorId,
            createdAt: doc.data().createdAt,
        }));

        setReplies(retrievedReplies);
        setLoading(false);
        },
        (err) => {
        setError(err.message);
        setLoading(false);
        }
    );

    return () => {
        unsubscribe();
    };
  }, [expanded, postId]);

  async function submitReply() {
    const text = replyText.trim();
    const user = auth.currentUser;

    if (!text || text.length > 2000 || !user || submitting || postDeleted) return;

    setSubmitting(true);
    setError("");

    try {
        await addDoc(repliesRef, { text: text, authorId: user.uid, createdAt: serverTimestamp(), });

        setReplyText("");
        setReplying(false);
        setExpanded(true);
    } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
    } finally {
        setSubmitting(false);
    }
  }

  async function deleteReply(reply: Reply) {
    const user = auth.currentUser;

    if (
        !user ||
        reply.authorId !== user.uid ||
        deletingReplyId !== null
    ) return;

    if (!window.confirm("Are you sure you want to delete this reply?")) {
        return;
    }

    setDeletingReplyId(reply.id);
    setError("");

    try {
        const replyRef = doc(db, "posts", postId, "replies", reply.id);

        await deleteDoc(replyRef);
    } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
    } finally {
        setDeletingReplyId(null);
    }
  }

  function toggleReplying() {
    if (expanded) {
        setExpanded(false);
        setReplying(true);
    } else {
        setReplying((previous) => !previous);
    }
  }

  function toggleReplies() {
    setExpanded((previous) => !previous);
    setReplying(false);
  }

  return (
    <div className="kukui-is__replies">
        <div className="kukui-is__reply-actions">
            {!postDeleted && <Likes postId={postId} />}
            {!postDeleted && (
                <button
                type="button"
                className="kukui-is__reply-toggle"
                aria-expanded={replying}
                aria-controls={`${replyInputId}-section`}
                onClick={toggleReplying}
                >
                <ReplyIcon />
                {replying ? "Cancel Reply" : "Reply"}
                </button>
            )}

            <button
                type="button"
                className="kukui-is__reply-toggle"
                aria-expanded={expanded}
                aria-controls={`${replyInputId}-section`}
                onClick={toggleReplies}
            >
                {expanded ? "Hide Replies" : "Show Replies"}
            </button>
        </div>

        <div id={`${replyInputId}-section`} hidden={!expanded && (!replying || postDeleted)}>
          {(expanded || (replying && !postDeleted)) && (
            <div className="kukui-is__reply-section">
                {expanded && (
                <>
                    {loading && <p role="status">Loading replies...</p>}

                    {!loading && !error && replies.length === 0 && (
                        <p>No replies yet.</p>
                    )}

                    {replies.map((reply) => (
                        <article
                        key={reply.id}
                        className="kukui-is__reply"
                        >
                        <div className="kukui-is__post-header">
                            <strong>
                                {reply.authorId === auth.currentUser?.uid
                                ? "You"
                                : "Anonymous learner"}
                            </strong>

                            <div className="kukui-is__post-actions">
                                <span>
                                {reply.createdAt
                                    ? reply.createdAt.toDate().toLocaleString()
                                    : "Sending..."}
                                </span>

                                {reply.authorId === auth.currentUser?.uid && (
                                <button
                                    type="button"
                                    className="kukui-is__delete-button"
                                    disabled={deletingReplyId !== null}
                                    onClick={() => deleteReply(reply)}
                                >
                                    {deletingReplyId === reply.id
                                    ? "Deleting..."
                                    : "Delete"}
                                </button>
                                )}
                            </div>
                        </div>

                        <p className="kukui-is__post-text">
                            {reply.text}
                        </p>
                        </article>
                    ))}
                </>
                )}

                {!postDeleted && (
                    <div className="kukui-is__composer">
                        <label htmlFor={replyInputId}>
                            Write a reply
                        </label>

                        <textarea
                            id={replyInputId}
                            className="kukui-is__textarea"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="Share your response..."
                            maxLength={2000}
                            rows={2}
                            disabled={submitting}
                        />

                        <button
                            type="button"
                            className="kukui-is__button"
                            disabled={submitting || !replyText.trim()}
                            onClick={submitReply}
                        >
                            {submitting ? "Submitting..." : "Submit Reply"}
                        </button>
                    </div>
                )}

                {postDeleted && (
                    <p className="kukui-is__deleted-text">
                        This post is closed to new replies.
                    </p>
                )}

                {error && (
                    <p className="kukui-is__error" role="alert">
                        {error}
                    </p>
                )}
            </div>
          )}
        </div>
    </div>
  );
}
