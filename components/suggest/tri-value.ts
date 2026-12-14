/** Üç durumlu değer → form metni (sunucu ve istemci ortak). */
export const triValue = (v: boolean | null | undefined): "true" | "false" | "" => (v === true ? "true" : v === false ? "false" : "")
