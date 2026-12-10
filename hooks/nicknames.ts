const AGENT_HEAD = /^Agent "(.*)"$/

/** Whether a notice head is an `Agent "<desc>"` one, the head `subagentHead` rewrites. */
export const isAgentHead = (head: string): boolean => AGENT_HEAD.test(head)

/** An `Agent "<desc>"` notice head rewritten to `<nickname> · <desc>` (the nickname alone for an empty desc), or null for any other head. */
export const subagentHead = (head: string, nickname: string): string | null => {
  const match = AGENT_HEAD.exec(head)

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
