import { useMemo } from 'react';
import { ExtrudeGeometry, Shape } from 'three';

/** Side profile of a compact hatchback (x = length, front at +x; y = height), in metres. */
const BODY_PROFILE: [number, number][] = [
  [-2.12, 0.3],
  [2.08, 0.3],
  [2.16, 0.52],
  [2.06, 0.78],
  [0.95, 0.92],
  [0.12, 1.4],
  [-1.5, 1.43],
  [-2.02, 1.08],
  [-2.14, 0.76],
];

const GLASS_PROFILE: [number, number][] = [
  [0.84, 0.95],
  [0.14, 1.35],
  [-1.46, 1.37],
  [-1.92, 1.04],
  [-1.9, 0.95],
];

const BODY_WIDTH = 1.62;
const BEVEL = 0.08;
const WHEELS: [number, number][] = [
  [1.3, 1],
  [1.3, -1],
  [-1.32, 1],
  [-1.32, -1],
];
const WHEEL_RADIUS = 0.33;
const TRACK_HALF = 0.78;

function extrude(points: [number, number][], depth: number, bevel: number) {
  const shape = new Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 5,
    curveSegments: 4,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

const CAR_COLORS = {
  /** For a paint whose name does not tell its colour. */
  body: '#5d7a9c',
  glass: '#0d1b2a',
  tyre: '#141e2c',
  rim: '#d4c4a8',
  light: '#f4f1de',
  rear: '#d99a7e',
} as const;

/** Stylised default car in the colour of the vehicle, shown until a glTF model of the real one is uploaded. */
export function CarModel({ paint = CAR_COLORS.body }: { paint?: string }) {
  const body = useMemo(() => extrude(BODY_PROFILE, BODY_WIDTH, BEVEL), []);
  const glass = useMemo(() => extrude(GLASS_PROFILE, BODY_WIDTH + 2 * BEVEL + 0.02, 0.02), []);

  return (
    <group name="default-car">
      <mesh geometry={body} castShadow receiveShadow>
        <meshPhysicalMaterial color={paint} metalness={0.2} roughness={0.38} clearcoat={1} clearcoatRoughness={0.15} />
      </mesh>
      <mesh geometry={glass}>
        <meshPhysicalMaterial color={CAR_COLORS.glass} metalness={0.2} roughness={0.08} clearcoat={1} />
      </mesh>
      {[1, -1].map((side) => (
        <group key={side}>
          <mesh position={[2.13, 0.66, side * 0.6]}>
            <boxGeometry args={[0.08, 0.08, 0.32]} />
            <meshStandardMaterial color={CAR_COLORS.light} emissive={CAR_COLORS.light} emissiveIntensity={0.9} />
          </mesh>
          <mesh position={[-2.17, 0.88, side * 0.64]}>
            <boxGeometry args={[0.06, 0.1, 0.26]} />
            <meshStandardMaterial color={CAR_COLORS.rear} emissive={CAR_COLORS.rear} emissiveIntensity={0.7} />
          </mesh>
        </group>
      ))}
      {WHEELS.map(([x, side]) => (
        <group key={`${x}-${side}`} position={[x, WHEEL_RADIUS, side * TRACK_HALF]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[WHEEL_RADIUS, WHEEL_RADIUS, 0.24, 40]} />
            <meshStandardMaterial color={CAR_COLORS.tyre} roughness={0.9} />
          </mesh>
          <mesh position={[0, side * 0.125, 0]}>
            <cylinderGeometry args={[0.21, 0.21, 0.01, 32]} />
            <meshStandardMaterial color={CAR_COLORS.rim} metalness={0.7} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
