/**
 * Frame-rate-independent smoothing factor. The game's per-frame
 * `lerp(current, target, k)` constants were tuned at 60 fps; applied
 * once per frame, they converge twice as fast at 120 Hz and half as
 * fast at 30. This returns the factor that covers the same ground over
 * `delta` seconds as `k` does over one 60 fps frame, so the feel is
 * identical at any refresh rate (and exactly `k` at 60 fps).
 */
export function frameLerp(k60: number, delta: number): number {
  return 1 - Math.pow(1 - k60, delta * 60)
}
