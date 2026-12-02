/**
 * Guards for values that arrive from other players over Playroom. The
 * room is public and peer-to-peer with no authoritative server, so anyone
 * can open devtools and send arbitrary payloads. These don't try to stop
 * ordinary cheating (a meme toy can live with that) — they stop a hostile
 * or buggy peer from wedging *our* client: NaN health that never reaches
 * 0 (so respawn never fires), negative damage, NaN positions.
 */

/** True for a real, finite number — rejects NaN, ±Infinity and
 * non-number types (payloads are untyped on the wire). */
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * Clamp a peer-reported damage amount to [0, max], where `max` is the
 * most that attack kind can legitimately deal. Anything that isn't a
 * finite number counts as 0.
 */
export function clampPeerDamage(raw: unknown, max: number): number {
  if (!isFiniteNumber(raw)) return 0
  return Math.min(max, Math.max(0, raw))
}
