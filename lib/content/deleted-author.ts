/** Silinmiş üye yer tutucusu; bağımlılıksız (forum.ts'i çekmeden her yerden içe aktarılabilir). */
export const DELETED_AUTHOR = { username: "silinmis-uye", displayName: "Silinmiş üye", image: null }
/** Silinmiş üye kullanıcı adları ("silinmis-uye" ve hesap silmede üretilen "silinmis-<kimlik>"). */
export const isDeletedAuthorUsername = (username: string) => username.startsWith("silinmis-")
