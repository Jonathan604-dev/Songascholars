import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils/cn";

export interface UserAvatarProps {
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function UserAvatar({
  firstName = "S",
  lastName = "F",
  avatarUrl,
  size = "md",
  className,
}: UserAvatarProps) {
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  const sizeClass =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
        ? "h-12 w-12 text-base"
        : "h-10 w-10 text-xs";

  return (
    <Avatar className={cn(sizeClass, className)}>
      {avatarUrl && (
        <AvatarImage src={avatarUrl} alt={`${firstName} ${lastName}`} />
      )}
      <AvatarFallback>{initials}</AvatarFallback>
    </Avatar>
  );
}
