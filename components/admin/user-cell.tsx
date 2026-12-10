import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export function UserAvatar({ name, src, size = "default" }: { name: string; src: string | null; size?: "default" | "lg" | "sm" }) {
  return (
    <Avatar size={size}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback className="bg-secondary font-semibold text-secondary-foreground">{name.trim().charAt(0).toLocaleUpperCase("tr") || "?"}</AvatarFallback>
    </Avatar>
  )
}
