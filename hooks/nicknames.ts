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

/** The role each agent type plays in the pane. */
export const ROLES: Readonly<Record<string, string>> = {
  'general-purpose': 'The Dude',
  Explore: 'The Snoop',
  'code-reviewer': 'The Nitpicker',
  'web-fetch': 'The Newsie',
  'claude-code-guide': 'The Smartass',
  Plan: 'The Brains',
  'ci-log-triager': 'The Snitch',
}

/** The role of any agent type without one of its own. */
export const FALLBACK_ROLE = 'The Rando'

/** The role of an agent type, or the fallback role for an unknown or missing type. */
export const roleOf = (type: string | undefined): string =>
  type !== undefined && Object.hasOwn(ROLES, type) ? ROLES[type]! : FALLBACK_ROLE

const isRoleName = (value: string, role: string): boolean =>
  value === role || (value.startsWith(`${role} `) && /^\d+$/.test(value.slice(role.length + 1)))

/** The next free name for an agent type: its role, numbered from 2 once the role is taken. */
export const nameFor = (type: string | undefined, given: Readonly<Record<string, string>>): string => {
  const role = roleOf(type)
  const taken = Object.values(given).filter((value) => isRoleName(value, role)).length

  return taken === 0 ? role : `${role} ${taken + 1}`
}

/** `given` with the agent added under its teammate name or next role name; unchanged when the id is already there. */
export const addAgent = (
  given: Readonly<Record<string, string>>,
  id: string,
  type: string | undefined,
  name?: string,
): Record<string, string> => {
  if (Object.hasOwn(given, id)) {
    return { ...given }
  }

  return { ...given, [id]: name !== undefined && name !== '' ? name : nameFor(type, given) }
}
