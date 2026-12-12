import type { Metadata } from "next"
import { Suspense } from "react"
import { UsersRound } from "lucide-react"

import { DataTable, ResultCount, Rh, RowLink, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { EmptyState } from "@/components/admin/empty-state"
import { FilterBar } from "@/components/admin/filter-bar"
import { AdminPagination } from "@/components/admin/pagination"
import { PageHeader } from "@/components/admin/page-header"
import { RoleBadge, signInLabel, UserStatusBadge } from "@/components/admin/user-status"
import { UserAvatar } from "@/components/admin/user-cell"
import { oneOf, pageParam, requireViewer, textParam } from "@/components/admin/viewer"
import { formatDay } from "@/components/forum/format"
import { ROLE_LABEL, USER_STATUS_LABEL } from "@/lib/admin-labels"
import { isAdmin } from "@/lib/authz"
import { listUsers } from "@/lib/services/admin/users"

export const metadata: Metadata = { title: "Kullanıcılar" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>
const ROLES = ["MEMBER", "MODERATOR", "ADMIN"] as const
const STATUSES = ["ACTIVE", "SUSPENDED", "DELETED"] as const

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer()
  const admin = isAdmin(viewer)
  const sp = await searchParams
  const q = textParam(sp.q)
  const role = oneOf(sp.rol, ROLES)
  const status = oneOf(sp.durum, STATUSES)
  const result = await listUsers(viewer, { q, role, status, page: pageParam(sp.sayfa) })

  return (
    <>
      <FilterBar
        action="/admin/kullanicilar"
        fields={[
          { kind: "search", name: "q", label: admin ? "Ara (kullanıcı adı, ad, e-posta)" : "Ara (kullanıcı adı, ad)", value: q },
          { kind: "select", name: "rol", label: "Rol", value: role, allLabel: "Tüm roller", options: ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] })) },
          { kind: "select", name: "durum", label: "Durum", value: status, allLabel: "Tüm durumlar", options: STATUSES.map((s) => ({ value: s, label: USER_STATUS_LABEL[s] })) },
        ]}
      />
      <div className="mb-3">
        <ResultCount shown={result.items.length} total={result.total} noun="kullanıcı" />
      </div>
      {result.items.length === 0 ? (
        <EmptyState icon={UsersRound} title="Eşleşen kullanıcı yok" body="Aramayı ya da süzgeçleri değiştirip tekrar dene." />
      ) : (
        <DataTable caption="Kullanıcılar">
          <THead>
            <Th>Kişi</Th>
            {admin ? <Th>E-posta</Th> : null}
            {admin ? <Th>Giriş yöntemi</Th> : null}
            <Th>Rol</Th>
            <Th>Durum</Th>
            <Th>Katılım</Th>
            <Th numeric>Yorum</Th>
            <Th numeric>İleti</Th>
            <Th numeric>Açık şikâyet</Th>
          </THead>
          <TBody>
            {result.items.map((u) => (
              <Tr key={u.id} interactive>
                <Rh>
                  <div className="flex items-center gap-3">
                    <UserAvatar name={u.displayName} src={u.avatar} />
                    <div className="min-w-0">
                      <RowLink href={`/admin/kullanicilar/${u.id}`} className="block max-w-56 truncate">
                        {u.displayName}
                      </RowLink>
                      <p className="max-w-56 truncate text-sm text-muted-foreground">@{u.username}</p>
                    </div>
                  </div>
                </Rh>
                {admin ? (
                  <Td className="text-sm text-muted-foreground">
                    <div className="max-w-56 truncate">{u.email ?? ""}</div>
                  </Td>
                ) : null}
                {admin ? <Td className="whitespace-nowrap text-sm">{signInLabel(u.signInMethods)}</Td> : null}
                <Td>
                  <RoleBadge role={u.role} />
                </Td>
                <Td>
                  <UserStatusBadge u={u} />
                </Td>
                <Td className="whitespace-nowrap text-sm tabular-nums">{formatDay(u.createdAt)}</Td>
                <Td numeric>{u.reviewCount}</Td>
                <Td numeric>{u.postCount}</Td>
                <Td numeric className={u.openReportCount > 0 ? "font-semibold text-destructive" : "text-muted-foreground"}>
                  {u.openReportCount}
                </Td>
              </Tr>
            ))}
          </TBody>
        </DataTable>
      )}
      <AdminPagination base="/admin/kullanicilar" params={{ q, rol: role, durum: status }} page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function UsersPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Kullanıcılar" lead="Üyeleri ara, geçmişlerine bak, gerekirse uyar ya da askıya al." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
