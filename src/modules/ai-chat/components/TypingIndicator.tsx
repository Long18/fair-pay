import { memo } from "react";

export const TypingIndicator = memo(function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/assets/brand/bubble/chat-think.webp" alt="" width={32} height={32} className="size-8 shrink-0" />
      <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm bg-card px-4 py-3.5 shadow-sm">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-2 animate-[bounce_1.4s_ease-in-out_infinite] rounded-full bg-[#8E5FDB] motion-reduce:animate-none"
            style={{ animationDelay: `${i * 0.2}s` }}
          />
        ))}
      </div>
    </div>
  );
});
