/**
 * The drawing of a car in millimetres, facing right: x from the rear bumper to the front, y from the ground upwards.
 * All texts are path data. The underside with the arches of the wheels is not part of it, because it follows from the axles.
 */
export interface CarShape {
  axles: [rear: number, front: number];
  wheel: {
    radius: number;
    /** Radius of the opening in the body. */
    arch: number;
    rim: number;
    /** How many, and one of them around the hub, pointing up. */
    spokes: [count: number, path: string];
    /** A closed steel wheel: the "spokes" are its holes. */
    steel?: boolean;
  };
  /** Height of the underside. */
  sill: number;
  /** The outline: up the rear, over the roof, down the front. The roof begins where the rear ends. */
  tail: string;
  roof: string;
  nose: string;
  /** Seats, wheel and pillars of an open car. */
  behind?: string;
  windscreen?: string;
  antenna?: string;
  glass?: string;
  panes?: string;
  /** Where the paint reflects the light, from top to bottom. */
  shoulder: string;
  crease: string;
  glow: string;
  seams: string;
  /** Left edge, lower edge, width and height of the fuel filler flap. */
  flap?: [number, number, number, number];
  /** Left edge, lower edge and width. */
  handles: [number, number, number][];
  /** Bumpers, sills and grilles without paint. */
  dark: string;
  /** Width of the plastic around the wheels of off-road cars. */
  cladding?: number;
  mirror: string;
  mirrorFoot: string;
  darkMirror?: boolean;
  headlamp: string;
  daylight: string;
  tailLamp: string;
  tailLight: string;
  lines?: { path: string; color: string; width: number }[];
}
