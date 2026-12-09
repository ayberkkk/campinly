import type { Metadata } from "next"

import { UserCampListPage } from "@/components/account/user-camp-list"

export const metadata: Metadata = { title: "Kamp yaptıklarım", robots: { index: false } }

export default function StayedPage() {
  return <UserCampListPage list="stayed" />
}
