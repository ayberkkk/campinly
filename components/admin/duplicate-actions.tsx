"use client"

import Link from "next/link"
import { GitMerge, SplitSquareHorizontal } from "lucide-react"

import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { buttonVariants } from "@/components/ui/button"
import { dismissDuplicateAction } from "@/lib/actions/admin"

export function DuplicateActions({ aId, bId, aName, bName }: { aId: string; bId: string; aName: string; bName: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href={`/admin/kamplar/birlestir?a=${aId}&b=${bId}`} className={buttonVariants({ variant: "default", size: "sm", className: "min-h-11 sm:min-h-9" })}>
        <GitMerge aria-hidden="true" />
        Birleştir
        <span className="sr-only">: {aName} ve {bName}</span>
      </Link>
      <ConfirmDialog
        triggerVariant="outline"
        triggerSize="sm"
        triggerClassName="min-h-11 sm:min-h-9"
        trigger={<><SplitSquareHorizontal aria-hidden="true" />Farklı yerler</>}
        title="Bu iki alan farklı yerler mi?"
        description={`“${aName}” ve “${bName}” bir daha mükerrer aday olarak önerilmeyecek. İkisi de olduğu gibi kalır.`}
        confirmLabel="Farklı yerler"
        action={dismissDuplicateAction}
        fields={{ aId, bId }}
      />
    </div>
  )
}
