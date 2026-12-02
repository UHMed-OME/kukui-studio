export function LikeIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 10 L12 3 Q15 2 15 6 L14 9 H19 Q22 9 21 12 L19 20 H8 Z" />
      <rect x="2" y="10" width="4" height="10" rx="1" />
    </svg>
  );
}

export function ReplyIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 3 C6 3 3 6.5 3 11 C3 14 4.5 16 6 17 L5 21 L10 19 C17 20 21 16 21 11 C21 6.5 17 3 12 3 Z" />
    </svg>
  );
}