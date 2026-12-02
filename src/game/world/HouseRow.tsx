import { useEffect, useMemo } from 'react'
import { CuboidCollider, RigidBody } from '@react-three/rapier'

import { buildRow, facadeHeight, planRow } from './canalHouses'
import { RedLightWindow } from './RedLightWindow'
import { Shop, type ShopBrand } from './Shop'
import {
  HOUSE_DEPTH,
  HOUSE_GAP,
  HOUSE_ROW_START_Z,
  HOUSE_WIDTH,
  SHOP_DEPTH,
  SHOP_HEIGHT,
} from './constants'
import { getWindowAtlas } from './windowAtlas'

interface HouseRowProps {
  /** X of the house front line (facade). */
  frontX: number
  /** Y rotation. Use 0 for facade facing +Z, ±π/2 for facing ±X, etc. */
  facingY: number
  /** Index seed so the two sides don't get identical houses. */
  seed?: number
  /** House indices (within this row) that should render as red-light houses. */
  redLightIndices?: ReadonlySet<number>
  /** Indices to render as shops (with brand) instead of canal houses. */
  shopAtIndex?: ReadonlyMap<number, ShopBrand>
}

/**
 * A row of canal houses along Z, centred on the block. `frontX` is the X
 * coordinate of the facades; bodies extend HOUSE_DEPTH behind. The
 * whole row is two merged meshes (walls + trim, windows) plus one fixed
 * body holding a collider per house; shops and red-light cabins keep
 * their own components.
 */
export function HouseRow({
  frontX,
  facingY,
  seed = 0,
  redLightIndices,
  shopAtIndex,
}: HouseRowProps) {
  const specs = useMemo(
    () => planRow(seed, redLightIndices, new Set(shopAtIndex?.keys())),
    [seed, redLightIndices, shopAtIndex],
  )
  const geo = useMemo(() => buildRow(specs, frontX, facingY), [specs, frontX, facingY])
  useEffect(
    () => () => {
      geo.solid.dispose()
      geo.windows.dispose()
    },
    [geo],
  )
  const atlas = getWindowAtlas()

  const sin = Math.sin(facingY)
  const bodyX = frontX - (HOUSE_DEPTH / 2) * sin
  const shopBodyX = frontX - (SHOP_DEPTH / 2) * sin
  const stride = HOUSE_WIDTH + HOUSE_GAP

  return (
    <>
      <mesh geometry={geo.solid} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.88} />
      </mesh>
      <mesh geometry={geo.windows} receiveShadow>
        <meshStandardMaterial map={atlas} alphaTest={0.5} roughness={0.35} />
      </mesh>

      <RigidBody type="fixed" colliders={false}>
        {specs.map((h) => {
          // a shop house's ground floor is the shop's own collider
          const base = h.shopBelow ? h.ground : 0
          const H = facadeHeight(h)
          return (
            <CuboidCollider
              key={h.z}
              args={[h.width / 2, (H - base) / 2, HOUSE_DEPTH / 2]}
              position={[bodyX, (H + base) / 2, h.z]}
              rotation={[0, facingY, 0]}
            />
          )
        })}
      </RigidBody>

      {specs
        .filter((h) => h.redLight)
        .map((h) => (
          <group key={h.z} position={[bodyX, 0, h.z]} rotation={[0, facingY, 0]}>
            {[-1, 1].map((side) => (
              <RedLightWindow
                key={side}
                x={side * h.width * 0.24}
                y={1.95}
                width={1.1}
                height={2.4}
                zFront={HOUSE_DEPTH / 2 + 0.03}
                withSilhouette={side > 0}
              />
            ))}
          </group>
        ))}

      {[...(shopAtIndex ?? [])].map(([i, brand]) => (
        <Shop
          key={i}
          position={[shopBodyX, 0, HOUSE_ROW_START_Z + i * stride]}
          rotationY={facingY}
          brand={brand}
          width={stride - 0.01}
          depth={SHOP_DEPTH}
          height={SHOP_HEIGHT}
        />
      ))}
    </>
  )
}
