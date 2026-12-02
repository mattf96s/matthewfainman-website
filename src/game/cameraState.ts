/**
 * Mutable per-frame camera orientation shared between the player controller
 * (reads yaw to convert WASD to world-space) and the follow camera (reads
 * yaw/pitch to position itself).
 *
 * Kept out of Zustand: mouse-move runs ~100 Hz and would re-render the
 * scene tree every event.
 */
export const cameraState = {
  yaw: 0,
  pitch: 0.1,
  /** performance.now() timestamp until which the camera should shake. */
  shakeUntil: 0,
  /** Magnitude (metres) of the shake at peak. */
  shakeMagnitude: 0,
  /** The shake fades to nothing over its last this-many ms. */
  shakeFadeMs: 1,
}

/** Long shakes (hazard hits) hold full strength, then fade over this
 * tail. Short ones (gunfire, sword) fade over their whole duration. */
const MAX_FADE_MS = 350

export function triggerCameraShake(durationMs: number, magnitude: number) {
  const end = performance.now() + durationMs
  if (end > cameraState.shakeUntil) {
    cameraState.shakeUntil = end
    cameraState.shakeMagnitude = magnitude
    // Fading a 90ms gunshot over a fixed 350ms tail meant it started at
    // 90/350 ≈ 26% strength and never reached the magnitude asked for.
    cameraState.shakeFadeMs = Math.max(1, Math.min(MAX_FADE_MS, durationMs))
  }
}
