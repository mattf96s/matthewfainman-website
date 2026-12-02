/**
 * Persistence for the player's chosen display name. localStorage-backed
 * so the name survives sessions; all access is SSR-safe and wrapped
 * against storage being unavailable (private mode, blocked cookies).
 */

const STORAGE_KEY = 'ae:player-name'

export const NAME_MAX_LENGTH = 16

/** Control characters plus bidi marks/overrides/isolates: invisible in a
 * nametag, and a bidi override in a peer's name would make the kill feed
 * read backwards. */
const INVISIBLE_CHARS = /[\p{Cc}‎‏‪-‮⁦-⁩]/gu

/** Collapse whitespace, drop invisible control/bidi characters, and
 * clamp to the nametag-friendly max length. */
export function sanitizePlayerName(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(INVISIBLE_CHARS, '')
    .trim()
    .slice(0, NAME_MAX_LENGTH)
}

/**
 * Sanitize a display name received from another player. Peers sync their
 * own name, so it's untrusted: it may not be a string at all, or may be
 * megabytes long (which would stall troika's nametag layout for everyone
 * in the room). Returns null when nothing usable is left, so callers can
 * fall back.
 */
export function sanitizePeerName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  // Bound the regex work up front; whitespace collapsing can shrink the
  // input, so keep generous headroom over the final length.
  const clean = sanitizePlayerName(raw.slice(0, NAME_MAX_LENGTH * 8))
  return clean || null
}

/** The saved name, or '' when unset (callers fall back to the
 * Playroom-generated profile name). */
export function loadPlayerName(): string {
  if (typeof window === 'undefined') return ''
  try {
    return sanitizePlayerName(window.localStorage.getItem(STORAGE_KEY) ?? '')
  } catch {
    return ''
  }
}

export function savePlayerName(name: string): void {
  if (typeof window === 'undefined') return
  try {
    const clean = sanitizePlayerName(name)
    if (clean) window.localStorage.setItem(STORAGE_KEY, clean)
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable — name just won't persist */
  }
}
