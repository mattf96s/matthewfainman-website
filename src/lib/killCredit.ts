/** How recently we must have fired to claim a kill from an old client
 * that doesn't say who the killer was. */
export const LEGACY_KILL_WINDOW_MS = 1000

/**
 * Does a 'killed-by' announcement credit *us* with the kill?
 *
 * The victim broadcasts it to everyone (Playroom's RPC Mode.ALL delivers
 * it to the victim too). Current clients name the killer explicitly, so
 * only that player scores. Clients from before `killerId` existed get the
 * old "fired recently" guess, minus its worst failure: never credit the
 * victim with their own death.
 */
export function creditsKill(args: {
  /** `killerId` from the payload — untrusted, may be absent. */
  killerId: unknown
  /** Who sent the announcement (= the victim). */
  senderId: string
  myId: string
  msSinceLocalFire: number
}): boolean {
  const { killerId, senderId, myId, msSinceLocalFire } = args
  if (typeof killerId === 'string') return killerId !== '' && killerId === myId
  return senderId !== myId && msSinceLocalFire < LEGACY_KILL_WINDOW_MS
}
