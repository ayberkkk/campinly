import type { Metadata } from "next"

import { UserCampListPage } from "@/components/account/user-camp-list"

export const metadata: Metadata = { title: "Favorilerim", robots: { index: false } }

export default function FavoritesPage() {
  return <UserCampListPage list="favorite" />
}
