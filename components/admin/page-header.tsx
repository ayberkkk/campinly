/** Sayfa başlığı + açıklama + sağda eylemler (cross-brow `adm-page-head` örüntüsü). */
export function PageHeader({ title, lead, actions }: { title: string; lead?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-title font-bold text-primary">{title}</h1>
        {lead ? <p className="mt-1.5 max-w-prose text-muted-foreground">{lead}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
