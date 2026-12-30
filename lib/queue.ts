export const skills = ['api', 'ui', 'data', 'security'] as const
export type Skill = typeof skills[number]
export type Agent = { id: string; name: string; skills: Skill[]; capacity: number }
export type RequestInput = { title: string; priority: number; skill: Skill; effortPoints: number }
export type Ticket = RequestInput & {
  id: string
  createdAt: string
  agentId: string | null
  reason: 'no_matching_skill' | 'no_capacity' | null
}
export type Queue = { agents: Agent[]; requests: Ticket[] }
export class ValidationError extends Error {}

export function validate(value: unknown): RequestInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ValidationError('Expected a request object.')
  const { title, priority, skill, effortPoints } = value as RequestInput
  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120)
    throw new ValidationError('Enter a title between 3 and 120 characters.')
  if (![1, 2, 3].includes(priority)) throw new ValidationError('Choose a priority from 1 to 3.')
  if (!skills.includes(skill)) throw new ValidationError('Choose a supported skill.')
  if (!Number.isInteger(effortPoints) || effortPoints < 1 || effortPoints > 5)
    throw new ValidationError('Effort must be a whole number from 1 to 5.')
  return { title: title.trim(), priority, skill, effortPoints }
}

function compare(a: string, b: string) { return a < b ? -1 : a > b ? 1 : 0 }

export function assign({agents, requests}: Queue) {
  const remaining = new Map(agents.map(a => [a.id, a.capacity]))
  for (const r of requests) {
    if (r.agentId) remaining.set(r.agentId, remaining.get(r.agentId)! - r.effortPoints)
  }
  const pending = requests.filter(r => !r.agentId).sort((a, b) =>
    a.priority - b.priority || compare(a.createdAt, b.createdAt) || compare(a.id, b.id))
  return pending.map(r => {
    const matching = agents.filter(a => a.skills.includes(r.skill))
    const [winner] = matching.filter(a => remaining.get(a.id)! >= r.effortPoints)
      .sort((a, b) => remaining.get(b.id)! - remaining.get(a.id)! || compare(a.id, b.id))
    if (winner) remaining.set(winner.id, remaining.get(winner.id)! - r.effortPoints)
    return { ...r, agentId: winner?.id ?? null,
      reason: winner ? null : matching.length ? 'no_capacity' as const : 'no_matching_skill' as const }
  })
}
