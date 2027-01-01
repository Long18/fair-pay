import * as React from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type UserAvatarSize = "xs" | "sm" | "md" | "lg";

export function getInitials(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return "?";

  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const sizeClass: Record<UserAvatarSize, string> = {
  xs: "h-5 w-5",
  sm: "h-6 w-6",
  md: "h-8 w-8",
  lg: "h-10 w-10",
};

const fallbackTextClass: Record<UserAvatarSize, string> = {
  xs: "text-[8px]",
  sm: "text-[10px]",
  md: "text-xs",
  lg: "text-sm",
};

interface UserAvatarProps {
  user: {
    full_name: string | null;
    avatar_url: string | null;
  };
  size?: UserAvatarSize;
  className?: string;
}

type ImgState = "loading" | "loaded" | "error";

export function UserAvatar({ user, size = "md", className }: UserAvatarProps) {
  const [imgState, setImgState] = React.useState<ImgState>(
    user.avatar_url ? "loading" : "error"
  );

  // Reset when the avatar URL changes (e.g. after upload)
  React.useEffect(() => {
    setImgState(user.avatar_url ? "loading" : "error");
  }, [user.avatar_url]);

  const initials = getInitials(user.full_name);
  const altName = user.full_name ?? "User";

  return (
    <Avatar owner={user.full_name} className={cn(sizeClass[size], "shrink-0", className)}>
      {user.avatar_url ? (
        <AvatarImage
          src={user.avatar_url}
          alt={altName}
          loading="lazy"
          onLoad={() => setImgState("loaded")}
          onError={() => setImgState("error")}
          className={cn(
            "transition-opacity duration-300",
            imgState === "loaded" ? "opacity-100" : "opacity-0"
          )}
        />
      ) : null}

      {/* Radix shows AvatarFallback while image is loading or errored */}
      <AvatarFallback
        delayMs={0}
        className={cn(
          "bg-muted text-foreground font-medium",
          fallbackTextClass[size]
        )}
      >
        {imgState === "loading" ? (
          // Pulse skeleton while image fetches
          <span
            className="absolute inset-0 rounded-full bg-muted animate-pulse"
            aria-hidden="true"
          />
        ) : (
          initials
        )}
      </AvatarFallback>
    </Avatar>
  );
}
