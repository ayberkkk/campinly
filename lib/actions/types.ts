export type ActionState = {
  ok?: boolean
  message?: string // Türkçe, kullanıcıya gösterilir
  fieldErrors?: Record<string, string[]> // alan adı → Türkçe hata mesajları
  values?: Record<string, string> // hata durumunda formu doldurmak için (şifreler hariç)
  applied?: boolean // yalnızca submitCampsiteEditAction: true = doğrulanmış işletmeci, bilgi hemen yayına girdi
}

export const initialActionState: ActionState = {}
