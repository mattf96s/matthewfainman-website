import { useEffect, useRef } from 'react'

/**
 * Live footprint of one moving vehicle, rewritten by its hazard every
 * frame. Axis-aligned: every vehicle on the map drives along Z.
 */
export interface VehicleBox {
  x: number
  z: number
  halfX: number
  halfZ: number
  /** Roof height above the road, metres. */
  height: number
  /** False while parked off-map (idle bikes). */
  active: boolean
  /** False while stopped: a tram dwelling at a stop doesn't knock
   * pedestrians over. */
  moving: boolean
  /** Trams and cars are cover; a bike and rider are too thin to be. */
  blocksShots: boolean
}

/**
 * Every vehicle currently on the map. Read by ambient NPCs (who get
 * knocked down) and by the gun (shots stop at trams and cars).
 *
 * Module-level like `playerPosition`: it changes every frame, so it must
 * never go through Zustand.
 */
export const vehicleBoxes = new Set<VehicleBox>()

/**
 * Registers a vehicle footprint for this component's lifetime. Mutate the
 * returned box in `useFrame`; it's the same object every render.
 */
export function useVehicleBox(
  shape: Pick<VehicleBox, 'halfX' | 'halfZ' | 'height' | 'blocksShots'>,
): VehicleBox {
  const box = useRef<VehicleBox | null>(null)
  if (box.current === null) {
    box.current = { x: 0, z: 0, active: false, moving: false, ...shape }
  }
  const current = box.current
  useEffect(() => {
    vehicleBoxes.add(current)
    return () => {
      vehicleBoxes.delete(current)
    }
  }, [current])
  return current
}
