import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { FileClock } from "lucide-react"

import { DataTable, ResultCount, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { EmptyState } from "@/components/admin/empty-state"
import { FilterBar } from "@/components/admin/filter-bar"
import { AdminPagination } from "@/components/admin/pagination"
import { PageHeader } from "@/components/admin/page-header"
import { pageParam, requireViewer, textParam } from "@/components/admin/viewer"
import { RelativeTime } from "@/components/forum/relative-time"
import { REPORT_TARGET_LABEL } from "@/lib/admin-labels"
import { listAuditActions, listAuditLog } from "@/lib/services/admin/audit"

export const metadata: Metadata = { title: "Denetim kaydı" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>

const TARGET_LABEL: Record<string, string> = { ...REPORT_TARGET_LABEL, USER: "Üye" }

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("audit.view")
  const sp = await searchParams
  const actions = await listAuditActions(viewer)
  const action = actions.find((a) => a.action === textParam(sp.eylem, 60))?.action
  const actor = textParam(sp.aktor, 40)
  const targetUser = textParam(sp.hedef, 40)
  const result = await listAuditLog(viewer, { action, actor, targetUser, page: pageParam(sp.sayfa) })

  return (
    <>
      <FilterBar
        action="/admin/denetim"
        fields={[
          { kind: "select", name: "eylem", label: "Eylem", value: action, allLabel: "Tüm eylemler", options: actions.map((a) => ({ value: a.action, label: a.label })) },
          { kind: "search", name: "aktor", label: "Yapan (kullanıcı adı)", value: actor },
          { kind: "search", name: "hedef", label: "Hedef üye (kullanıcı adı)", value: targetUser },
        ]}
      />
      <div className="mb-3">
        <ResultCount shown={result.items.length} total={result.total} noun="kayıt" />
      </div>
      {result.items.length === 0 ? (
        <EmptyState icon={FileClock} title="Kayıt yok" body="Süzgeçlere uyan moderasyon işlemi bulunamadı." />
      ) : (
        <DataTable caption="Denetim kaydı, yeniden eskiye">
          <THead>
            <Th>Zaman</Th>
            <Th>Yapan</Th>
            <Th>Eylem</Th>
            <Th>Hedef</Th>
            <Th>Ayrıntı</Th>
          </THead>
          <TBody>
            {result.items.map((r) => (
              <Tr key={r.id} className="align-top">
                <Rh className="text-sm whitespace-nowrap">
                  <RelativeTime iso={r.createdAt} withTime />
                </Rh>
                <Td className="text-sm whitespace-nowrap">
                  {r.actor ? (
                    <Link href={`/admin/kullanicilar/${r.actor.id}`} className="font-medium text-primary underline underline-offset-2">
                      @{r.actor.username}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">Silinmiş üye</span>
                  )}
                </Td>
                <Td className="font-medium">{r.actionLabel}</Td>
                <Td className="text-sm">
                  {TARGET_LABEL[r.targetType] ?? r.targetType}
                  {r.targetHref ? (
                    <>
                      {" · "}
                      <Link href={r.targetHref} className="text-primary underline underline-offset-2">
                        ayrıntı<span className="sr-only"> ({TARGET_LABEL[r.targetType] ?? r.targetType})</span>
                      </Link>
                    </>
                  ) : null}
                </Td>
                <Td className="max-w-md text-sm break-words whitespace-normal text-foreground/80">{r.summary ?? <span className="text-muted-foreground">-</span>}</Td>
              </Tr>
            ))}
          </TBody>
        </DataTable>
      )}
      <AdminPagination base="/admin/denetim" params={{ eylem: action, aktor: actor, hedef: targetUser }} page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function AuditPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Denetim kaydı" lead="Her moderasyon işlemi kim, ne zaman, neden bilgisiyle burada tutulur." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
