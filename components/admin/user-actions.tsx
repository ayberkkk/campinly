"use client"

import { useId } from "react"
import { OctagonAlert, ShieldAlert, ShieldCheck, ShieldOff, Trash2, UserCog } from "lucide-react"

import { ActionButton } from "@/components/admin/action-button"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { CONTROL_CLASS, DurationSelect } from "@/components/admin/form-bits"
import { deleteUserAction, setUserRoleAction, suspendUserAction, unsuspendUserAction, warnUserAction } from "@/lib/actions/admin"
import { ROLE_LABEL } from "@/lib/admin-labels"

type Role = "MEMBER" | "MODERATOR" | "ADMIN"

function RoleSelect({ current }: { current: Role }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-medium">
        Yeni rol
      </label>
      <select id={id} name="role" defaultValue={current} className={CONTROL_CLASS}>
        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
    </div>
  )
}

function ContentMode() {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-[0.9375rem] font-medium">Paylaştığı içeriklere ne olsun?</legend>
      {[
        { v: "anonymize", t: "Anonimleştir", d: "İçerikler “Silinmiş üye” adıyla kalır (varsayılan)." },
        { v: "delete", t: "İçerikleri de sil", d: "Yorum, ileti ve fotoğrafları kaldırılır." },
      ].map((o) => (
        <label key={o.v} className="flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
          <input type="radio" name="contentMode" value={o.v} defaultChecked={o.v === "anonymize"} className="mt-1 size-5 shrink-0 cursor-pointer accent-destructive" />
          <span className="flex flex-col gap-0.5">
            <span className="text-[0.9375rem] font-medium leading-snug">{o.t}</span>
            <span className="text-sm text-muted-foreground">{o.d}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export function UserActions({
  user,
  abilities,
}: {
  user: { id: string; username: string; role: Role; suspended: boolean }
  abilities: { warn: boolean; suspend: boolean; unsuspend: boolean; assignRole: boolean; delete: boolean }
}) {
  const sm = { triggerSize: "sm" as const, triggerClassName: "min-h-11 sm:min-h-9" }
  const fields = { userId: user.id }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {abilities.warn ? (
        <ConfirmDialog
          {...sm}
          trigger={<><ShieldAlert aria-hidden="true" />Uyar</>}
          title={`@${user.username} uyarılsın mı?`}
          description="Üyeye site içi bildirim ve e-posta gider; mesajı moderatör kimliği olmadan görür."
          confirmLabel="Uyarıyı gönder"
          action={warnUserAction}
          fields={fields}
          reason={{ name: "message", label: "Uyarı mesajı", required: true, minLength: 10, maxLength: 500, placeholder: "Ne yanlıştı, ne yapmasını bekliyorsun? (10-500 karakter)" }}
        />
      ) : null}
      {abilities.suspend && !user.suspended ? (
        <ConfirmDialog
          {...sm}
          triggerVariant="destructive"
          trigger={<><OctagonAlert aria-hidden="true" />Askıya al</>}
          title={`@${user.username} askıya alınsın mı?`}
          description="Üye süre boyunca yazamaz (okuma ve hesap ayarları açık kalır). Süre ve gerekçe e-postayla bildirilir."
          confirmLabel="Askıya al"
          destructive
          action={suspendUserAction}
          fields={fields}
          reason={{ label: "Gerekçe (üyeye de gösterilir)", required: true, minLength: 5, maxLength: 500 }}
        >
          <DurationSelect />
        </ConfirmDialog>
      ) : null}
      {abilities.unsuspend && user.suspended ? (
        <ActionButton action={unsuspendUserAction} fields={fields} size="sm" className="min-h-11 sm:min-h-9">
          <ShieldCheck aria-hidden="true" />
          Askıyı kaldır
        </ActionButton>
      ) : null}
      {abilities.assignRole ? (
        <ConfirmDialog
          {...sm}
          trigger={<><UserCog aria-hidden="true" />Rolü değiştir</>}
          title={`@${user.username} için rol`}
          description="Moderatör ve yönetici yetkileri hemen geçerli olur. Son aktif yönetici düşürülemez."
          confirmLabel="Rolü kaydet"
          action={setUserRoleAction}
          fields={fields}
        >
          <RoleSelect current={user.role} />
        </ConfirmDialog>
      ) : null}
      {abilities.delete ? (
        <ConfirmDialog
          {...sm}
          triggerVariant="destructive"
          trigger={<><Trash2 aria-hidden="true" />Hesabı sil</>}
          title={`@${user.username} hesabı silinsin mi?`}
          description="Hesap kalıcı olarak kapanır, üyenin oturumları düşer ve e-posta ile bildirilir."
          confirmLabel="Hesabı sil"
          destructive
          irreversible
          action={deleteUserAction}
          fields={fields}
          typeToConfirm={{ name: "confirmUsername", value: user.username, label: `Onaylamak için kullanıcı adını yaz: ${user.username}` }}
        >
          <ContentMode />
        </ConfirmDialog>
      ) : null}
      {!abilities.warn && !abilities.suspend && !abilities.unsuspend && !abilities.assignRole && !abilities.delete ? (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <ShieldOff className="size-4" aria-hidden="true" />
          Bu hesap için kullanabileceğin bir eylem yok.
        </p>
      ) : null}
    </div>
  )
}
