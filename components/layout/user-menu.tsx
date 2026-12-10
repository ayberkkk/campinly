"use client"

import Link from "next/link"
import { useTransition } from "react"
import { Bookmark, CircleUser, LogOut, MapPinPlus, ShieldCheck, Tent, UserRound } from "lucide-react"

import { signOutAction } from "@/lib/actions/auth"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type UserMenuUser = {
  username?: string | null
  name?: string | null
  email?: string | null
  image?: string | null
  /** Moderatör/yönetici ise "Yönetim" bağlantısı gösterilir. */
  role?: "MEMBER" | "MODERATOR" | "ADMIN"
}

export function UserMenu({ user }: { user: UserMenuUser }) {
  const [pending, startTransition] = useTransition()
  const label = user.username ?? user.name ?? user.email ?? "Hesabım"
  const initial = label.trim().charAt(0).toLocaleUpperCase("tr") || "?"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Hesap menüsü: ${label}`}
        className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 transition-transform duration-150 ease-out-strong"
      >
        <Avatar size="lg">
          {user.image ? <AvatarImage src={user.image} alt="" /> : null}
          <AvatarFallback className="bg-primary text-primary-foreground font-semibold">
            {initial}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-2">
            <span className="text-sm font-semibold text-foreground">{label}</span>
            {user.email ? (
              <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
            ) : null}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/hesap" />} className="min-h-11 gap-2 text-[0.9375rem]">
          <UserRound className="size-4" aria-hidden="true" />
          Hesabım
        </DropdownMenuItem>
        {user.username ? (
          <DropdownMenuItem render={<Link href={`/u/${user.username}`} />} className="min-h-11 gap-2 text-[0.9375rem]">
            <CircleUser className="size-4" aria-hidden="true" />
            Herkese açık profilim
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem render={<Link href="/hesap/favoriler" />} className="min-h-11 gap-2 text-[0.9375rem]">
          <Bookmark className="size-4" aria-hidden="true" />
          Favorilerim
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/hesap/kamp-yaptiklarim" />} className="min-h-11 gap-2 text-[0.9375rem]">
          <Tent className="size-4" aria-hidden="true" />
          Kamp yaptıklarım
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/kamp-oner" />} className="min-h-11 gap-2 text-[0.9375rem]">
          <MapPinPlus className="size-4" aria-hidden="true" />
          Kamp alanı öner
        </DropdownMenuItem>
        {user.role === "MODERATOR" || user.role === "ADMIN" ? (
          <DropdownMenuItem render={<Link href="/admin" />} className="min-h-11 gap-2 text-[0.9375rem]">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Yönetim
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem
          disabled={pending}
          onClick={() => startTransition(() => signOutAction())}
          className="min-h-11 gap-2 text-[0.9375rem]"
        >
          <LogOut className="size-4" aria-hidden="true" />
          {pending ? "Çıkış yapılıyor…" : "Çıkış yap"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
