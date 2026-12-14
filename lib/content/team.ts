/** Campinly'nin resmî forum hesabı (scripts/seed-forum.ts). Ad ayrılmıştır (RESERVED_USERNAMES), üyeler alamaz; rozet buna bağlıdır. */
export const TEAM_USERNAME = "campinly"
export const isTeamUsername = (username: string) => username === TEAM_USERNAME
