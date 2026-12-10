import { UserRound } from "lucide-react";
import { cn } from "@/components/ui/cn";

/** Profile picture, or the first letter of the username as a fallback. */
export function UserAvatar({
  url,
  name,
  size = 32,
  className,
}: {
  url?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
}) {
  const style = { width: size, height: size };
  if (url)
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        style={style}
        className={cn(
          "shrink-0 rounded-full object-cover ring-1 ring-border",
          className,
        )}
      />
    );
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: Math.max(11, Math.round(size * 0.42)) }}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent-fg ring-1 ring-border",
        className,
      )}
    >
      {name ? name[0]!.toUpperCase() : <UserRound className="size-1/2" />}
    </span>
  );
}
