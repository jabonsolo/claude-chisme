const WOMEN_TITLES = ['Tía', 'Comadre', 'Doña', 'Madrina', 'Prima', 'Seño'] as const
const WOMEN_NAMES = ['Lupe', 'Chona', 'Chela', 'Toña', 'Licha', 'Meche', 'Conchita', 'Chayo', 'Lulú', 'Paty', 'Yoli', 'Rosi', 'Malena', 'Nena', 'Cata'] as const
const MEN_TITLES = ['Tío', 'Compadre', 'Don', 'Padrino', 'Primo', 'Profe'] as const
const MEN_NAMES = ['Beto', 'Memo', 'Chuy', 'Pancho', 'Nacho', 'Lalo', 'Paco', 'Toño', 'Goyo', 'Chema', 'Pepe', 'Rigo', 'Checo', 'Moncho', 'Tito'] as const

const pairs = (titles: readonly string[], names: readonly string[]): string[] =>
  titles.flatMap((title) => names.map((name) => `${title} ${name}`))

/** All 180 nicknames: each title with each name, women's titles first, then men's. */
export const NICKNAMES: readonly string[] = [
  ...pairs(WOMEN_TITLES, WOMEN_NAMES),
  ...pairs(MEN_TITLES, MEN_NAMES),
]

const FNV_OFFSET_BASIS = 2166136261
const FNV_PRIME = 16777619

/** FNV-1a over the id's UTF-16 code units. */
const hashId = (id: string): number => {
  let hash = FNV_OFFSET_BASIS

  for (let index = 0; index < id.length; index += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(index), FNV_PRIME) >>> 0
  }

  return hash
}

/** The same nickname for the same subagent call id, every time. */
export const nicknameOf = (id: string): string => NICKNAMES[hashId(id) % NICKNAMES.length]!

/** An `Agent "<desc>"` notice head rewritten to `<nickname> · <desc>` (the nickname alone for an empty desc), or null for any other head. */
export const subagentHead = (head: string, nickname: string): string | null => {
  const match = /^Agent "(.*)"$/.exec(head)

  if (match === null) {
    return null
  }

  return match[1] === '' ? nickname : `${nickname} · ${match[1]}`
}
