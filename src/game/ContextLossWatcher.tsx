import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'

import { useGameStore } from '../state/useGameStore'

/** How long to wait for the browser to hand the context back before
 * telling the player. Most losses (GPU reset, driver update, tab sent to
 * the background on iOS) come back within a second. */
const RESTORE_GRACE_MS = 2500

/**
 * Watches the canvas for WebGL context loss. three.js already does the
 * mechanics: it calls preventDefault() so the browser may restore the
 * context, then re-uploads every buffer and texture once it does. What it
 * can't do is help when the context never comes back (common after a
 * mobile GPU crash). The canvas then just freezes. After a grace period
 * this flags it so the HUD can offer a reload. Renders nothing.
 */
export function ContextLossWatcher() {
  const canvas = useThree((s) => s.gl.domElement)
  const setGraphicsLost = useGameStore((s) => s.setGraphicsLost)

  useEffect(() => {
    let timer: number | null = null
    const onLost = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => setGraphicsLost(true), RESTORE_GRACE_MS)
    }
    const onRestored = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
      setGraphicsLost(false)
    }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
    }
  }, [canvas, setGraphicsLost])

  return null
}
