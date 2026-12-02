import { useEffect, useState, useRef } from "react";
import {  collection,  onSnapshot,  doc,  setDoc,  deleteDoc,  serverTimestamp, } from "firebase/firestore";
import { db, auth } from "./firebase.js";
import { LikeIcon } from "./Icons.js";

type LikesProps = {
  postId: string;
};

export function Likes({ postId }: LikesProps) {
  const [likeCount, setLikeCount] = useState(0);
  const [liked, setLiked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submittingRef = useRef(false);

  useEffect(() => {
    setLoading(true);
    setError("");

    const likesRef = collection(
        db,
        "posts",
        postId,
        "likes"
    );

    const unsubscribe = onSnapshot(
        likesRef,
        (snapshot) => {
        setLikeCount(snapshot.size);

        setLiked(
            snapshot.docs.some(
            (document) => document.id === auth.currentUser?.uid
            )
        );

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
  }, [postId]);

    async function toggleLike() {
        const user = auth.currentUser;

        if (!user || loading || submittingRef.current) return;

        submittingRef.current = true;
        setSubmitting(true);
        setError("");

        try {
            const likeRef = doc(
            db,
            "posts",
            postId,
            "likes",
            user.uid
            );

            if (liked) {
            await deleteDoc(likeRef);
            } else {
            await setDoc(likeRef, {
                createdAt: serverTimestamp(),
            });
            }
        } catch (err) {
            setError(
            err instanceof Error ? err.message : String(err)
            );
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    }

      return (
        <div className="kukui-is__likes">
            <button
                type="button"
                className={`kukui-is__like-button${
                liked ? " kukui-is__like-button--liked" : ""
                }`}
                aria-pressed={liked}
                disabled={loading || submitting}
                onClick={toggleLike}
            >
                <LikeIcon filled={liked} />

                <span>
                    {liked ? "Liked" : "Like"}
                    {!loading && ` (${likeCount})`}
                </span>
            </button>

            {error && (
                <p className="kukui-is__error" role="alert">
                    {error}
                </p>
            )}
        </div>
      );
}