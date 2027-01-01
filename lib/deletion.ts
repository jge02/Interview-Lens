import { empty, type Data, type Session } from "./domain"
import { blankSession, selectRound } from "./preparation/planning"

export function inHistory(session: Session) {
  return !!(session.points.length || session.review?.text || session.records?.length)
}

export function deleteInterview(data: Data, id: string, round: number) {
  const entry = data.apps.find((item) => item.id === id)
  const sessions = entry?.sessions
  const target = sessions?.[round]
  if (!entry || !sessions || !target || !inHistory(target)) return false
  // Keep legacy round indexes stable. Later rounds refer to them by position.
  sessions[round] = { ...blankSession(), revision: (target.revision || 0) + 1 }
  entry.rounds[round] = empty()
  const remaining = sessions.findIndex(inHistory)
  if (remaining < 0) data.apps = data.apps.filter((item) => item !== entry)
  else if ((entry.current ?? 0) === round) selectRound(entry, remaining)
  return true
}

export function deleteTemplate(data: Data, title: string) {
  const index = data.jobs.findIndex((j) => j.title === title)
  if (index < 0) return false
  data.jobs.splice(index, 1)
  return true
}
