import { useCallback, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

import { broadcastShot } from '../multiplayer/netBridge'
import {
  isSnapshotStale,
  remoteRendered,
  remoteSnapshots,
} from '../multiplayer/playroomState'
import { FIRE_INTERVAL_MS, GUN_DAMAGE, GUN_RANGE } from '../multiplayer/shots'
import { rayAabbEnterT, rayCapsuleT, type Aabb } from '../lib/raycast'
import * as sfx from '../lib/sfx'
import { emitHit } from '../ui/hitmarker'
import { useGameStore } from '../state/useGameStore'
import { cameraState, triggerCameraShake } from './cameraState'
import { vehicleBoxes } from './hazards/vehicleBoxes'
import { PLAYER_HEIGHT, PLAYER_RADIUS } from './constants'
import { GunModel } from './GunModel'
import { isTouchDevice, mobileInput } from './mobileInput'
import { playerPosition } from './playerPosition'
import { shoulderOffset, SHOULDER_Y } from './shoulderAnchor'
import { STATIC_SHOT_BLOCKERS } from './world/shotBlockers'

const FORWARD = new THREE.Vector3()
const ORIGIN = new THREE.Vector3()
const MUZZLE = new THREE.Vector3()
const HIT = new THREE.Vector3()
/** Reused shoulder-offset scratch to avoid per-frame allocation. */
const SHOULDER = { x: 0, z: 0 }
/** Scratch box for testing the ray against each vehicle. */
const VEHICLE: Aabb = { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0 }

/**
 * Where the shot ray first enters solid scenery or a tram/car, searching
 * [from, to]; returns `to` if nothing is in the way. Entries before
 * `from` are ignored. That covers the stretch of ray between the camera
 * and the shooter, and a box the ray starts inside (a tram passing
 * through the shooter shouldn't swallow their shots).
 */
function firstBlockerT(origin: THREE.Vector3, dir: THREE.Vector3, from: number, to: number): number {
  let best = to
  for (const b of STATIC_SHOT_BLOCKERS) {
    const t = rayAabbEnterT(origin, dir, b)
    if (t !== null && t >= from && t < best) best = t
  }
  for (const v of vehicleBoxes) {
    if (!v.active || !v.blocksShots) continue
    VEHICLE.minX = v.x - v.halfX
    VEHICLE.maxX = v.x + v.halfX
    VEHICLE.minY = 0
    VEHICLE.maxY = v.height
    VEHICLE.minZ = v.z - v.halfZ
    VEHICLE.maxZ = v.z + v.halfZ
    const t = rayAabbEnterT(origin, dir, VEHICLE)
    if (t !== null && t >= from && t < best) best = t
  }
  return best
}

/** Extra hit-capsule radius beyond the visual body. This is a meme toy,
 * not a competitive shooter — err well on the side of "that counted". */
const HIT_PADDING = 0.25
/** Thumb-drag aiming is far coarser than a mouse — touch devices get a
 * fatter capsule, the mobile-shooter "aim assist" in its simplest form. */
const TOUCH_HIT_PADDING = 0.55

/**
 * Third-person shooting: the hit ray leaves the camera through screen
 * centre, so the crosshair is the ground truth for where shots land
 * (FollowCamera aims the view past the player for the same reason).
 * The gun mesh hangs off the player's right shoulder so others see
 * where we're aiming.
 *
 * Two input paths share one `fire()`:
 *   - Desktop: left mouse, but only once pointer-locked.
 *   - Mobile: the on-screen FIRE button (held → auto-repeat).
 *
 * We pick the closest remote player whose full-body capsule the ray
 * intersects within GUN_RANGE — tested against the *rendered* avatar
 * (which lerps behind the network snapshot), because players aim at what
 * they see. Trams, cars, houses and the ground are cover: the shot (and
 * its tracer) stops at the first one in the way, against coarse boxes
 * (see firstBlockerT).
 */
export function Gun() {
  const { camera } = useThree()
  const gunMesh = useRef<THREE.Group>(null)
  const lastFire = useRef(0)
  /** Pulse the gun forward briefly after each shot for a kick effect. */
  const recoilUntil = useRef(0)

  // Shared firing logic. Respects the fire-rate cooldown, so holding the
  // mobile FIRE button auto-repeats. Deliberately does NOT check pointer
  // lock (mobile has none) — the desktop handler adds that gate.
  const fire = useCallback(() => {
    const store = useGameStore.getState()
    if (store.weapon !== 'gun') return
    if (!store.started || store.paused || store.health <= 0) return

    const now = performance.now()
    if (now - lastFire.current < FIRE_INTERVAL_MS) return
    lastFire.current = now
    recoilUntil.current = now + 80

    // Crosshair-true ray: from the camera through screen centre, so
    // whatever sits under the crosshair is what gets hit.
    camera.getWorldPosition(ORIGIN)
    camera.getWorldDirection(FORWARD)

    // The camera floats ~6m behind the player, so the first stretch of
    // the ray is *behind* the avatar. Project the player onto the ray
    // and ignore anything meaningfully closer — you can't shoot what's
    // behind your own back. Small slack keeps body-hugging targets
    // shootable, and range is measured from the player, not the camera.
    const tPlayer =
      (playerPosition.x - ORIGIN.x) * FORWARD.x +
      (playerPosition.y + PLAYER_HEIGHT * 0.6 - ORIGIN.y) * FORWARD.y +
      (playerPosition.z - ORIGIN.z) * FORWARD.z
    const tMin = Math.max(0, tPlayer - 1)
    const tMax = tPlayer + GUN_RANGE

    // Find the closest remote-player hit. The snapshot y is the capsule
    // centre, so the test capsule spans the whole avatar — head to feet.
    let bestId: string | null = null
    let bestT = Infinity
    const hitRadius =
      PLAYER_RADIUS + (isTouchDevice() ? TOUCH_HIT_PADDING : HIT_PADDING)
    for (const [id, snap] of remoteSnapshots) {
      // stale = their tab is backgrounded; the avatar is hidden, so it
      // must not be hittable either
      if (snap.dead || isSnapshotStale(snap, now)) continue
      const pose = remoteRendered.get(id) ?? snap
      const t = rayCapsuleT(
        ORIGIN,
        FORWARD,
        pose.x,
        pose.y,
        pose.z,
        PLAYER_HEIGHT / 2,
        hitRadius,
      )
      if (t !== null && t >= tMin && t < bestT && t <= tMax) {
        bestT = t
        bestId = id
      }
    }

    // Cover: anything solid between us and the target eats the shot.
    // Searched from the shooter (tPlayer), not tMin: a tram right at our
    // back must not block shots fired away from it.
    const blockedAt = firstBlockerT(ORIGIN, FORWARD, Math.max(0, tPlayer), Math.min(bestT, tMax))
    if (bestId && blockedAt < bestT) bestId = null

    // Endpoint: hit point if we hit someone, else whatever stopped the
    // shot, else max range down the ray.
    const dist = bestId ? bestT : blockedAt
    HIT.copy(FORWARD).multiplyScalar(dist).add(ORIGIN)

    // Visual tracer starts at the gun muzzle (right shoulder, nudged forward),
    // NOT the eye. Emitting from the eye put the muzzle flash inside the player
    // capsule and the beam dead-on the view axis — so both were invisible to
    // the shooter. The endpoint stays the crosshair hit point, so aim and hit
    // detection are unchanged; only where the streak is drawn from moves.
    shoulderOffset(cameraState.yaw, SHOULDER)
    MUZZLE.set(
      playerPosition.x + SHOULDER.x + FORWARD.x * 0.4,
      playerPosition.y + SHOULDER_Y + FORWARD.y * 0.4,
      playerPosition.z + SHOULDER.z + FORWARD.z * 0.4,
    )

    // Broadcast to the network + local Tracers.
    broadcastShot(MUZZLE.x, MUZZLE.y, MUZZLE.z, HIT.x, HIT.y, HIT.z, bestId, GUN_DAMAGE)

    // Feedback: kick + shot sound; brighter "ding" + hitmarker on a tag.
    triggerCameraShake(90, 0.08)
    sfx.play('shoot')
    if (bestId) {
      sfx.play('hitConfirm')
      emitHit()
    }
  }, [camera])

  // Desktop: left mouse fires, but only once pointer-locked (the click
  // that grabs the lock is consumed for locking, not for a shot).
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return
      if (!document.pointerLockElement) return
      fire()
    }
    window.addEventListener('mousedown', onMouseDown)
    return () => window.removeEventListener('mousedown', onMouseDown)
  }, [fire])

  // Position the gun mesh on the local player's shoulder, aimed at the
  // camera-forward direction (= where bullets will go).
  useFrame(() => {
    // Mobile: auto-repeat while the on-screen FIRE button is held.
    if (mobileInput.firePressed) fire()

    const g = gunMesh.current
    if (!g) return

    // Hide the gun until we know where the player is, while dead, and
    // while the sword is out.
    if (!playerPosition.ready) {
      g.visible = false
      return
    }
    const store = useGameStore.getState()
    g.visible = store.health > 0 && store.weapon === 'gun'
    if (!g.visible) return

    const yaw = cameraState.yaw
    shoulderOffset(yaw, SHOULDER)
    let ox = SHOULDER.x
    let oz = SHOULDER.z

    // Recoil — pull the gun back briefly.
    const now = performance.now()
    if (now < recoilUntil.current) {
      const k = (recoilUntil.current - now) / 80
      ox -= -Math.sin(yaw) * 0.08 * k
      oz -= -Math.cos(yaw) * 0.08 * k
    }

    g.position.set(
      playerPosition.x + ox,
      playerPosition.y + SHOULDER_Y,
      playerPosition.z + oz,
    )
    g.rotation.y = yaw + Math.PI
  })

  return (
    <group ref={gunMesh} name="gun" visible={false}>
      <GunModel />
    </group>
  )
}
