import { type CSSProperties, useId } from 'react';
import { BODY_SIZES, carSize } from '../../lib/bodies';
import { paintColor } from '../../lib/paint';
import type { Vehicle } from '../../lib/types';
import { outlineOf } from './shapes/outline';
import type { CarShape } from './shapes/shape';
import { useCarShape } from './useCarShape';

const TRIM = '#15191e';
const ALLOY = '#cfd4d8';

function Wheel({ id, wheel }: { id: string; wheel: CarShape['wheel'] }) {
  const { radius, rim, steel } = wheel;
  const [count, spoke] = wheel.spokes;
  return (
    <g id={id}>
      <circle r={radius} fill="#14171b" />
      <circle r={radius - 9} fill="none" stroke="#2d3238" strokeWidth={7} />
      <circle r={rim + 22} fill="none" stroke="#22262b" strokeWidth={5} />
      <circle r={rim} fill={steel ? ALLOY : '#15191d'} />
      {!steel && (
        <>
          <circle r={170} fill="#6d747b" />
          <circle r={154} fill="none" stroke="#858c93" strokeWidth={5} />
          <circle r={92} fill="#23282d" />
          <circle r={rim - 5} fill="none" stroke={ALLOY} strokeWidth={13} />
        </>
      )}
      {Array.from({ length: count }, (_, i) => (
        <path key={i} d={spoke} transform={`rotate(${(360 / count) * i})`} fill={steel ? '#2a2f35' : ALLOY} />
      ))}
      <circle r={steel ? 62 : 50} fill={ALLOY} />
      <circle r={steel ? 40 : 27} fill="#2a2f35" />
      <circle r={rim + 3} fill="none" stroke="#000" strokeOpacity={0.45} strokeWidth={6} />
    </g>
  );
}

/** Everything of a car except its wheels, in the coordinates of the drawing: millimetres, upwards from the ground. */
function Body({ id, shape, paint, rx, length, height }: { id: string; shape: CarShape; paint: string; rx: number; length: number; height: number }) {
  const { axles, wheel, sill } = shape;
  const outline = outlineOf(shape, rx);
  const url = (name: string) => `url(#${id}${name})`;
  return (
    <>
      <defs>
        <clipPath id={`${id}clip`}>
          <path d={outline} />
        </clipPath>
        <linearGradient id={`${id}light`} gradientUnits="userSpaceOnUse" x1={0} y1={height} x2={0} y2={sill}>
          <stop stopColor="#fff" stopOpacity={0.22} />
          <stop offset={0.1} stopColor="#fff" stopOpacity={0.06} />
          <stop offset={0.36} stopColor="#fff" stopOpacity={0.13} />
          <stop offset={0.45} stopOpacity={0} />
          <stop offset={0.66} stopOpacity={0.2} />
          <stop offset={0.78} stopOpacity={0.12} />
          <stop offset={1} stopOpacity={0.5} />
        </linearGradient>
        <linearGradient id={`${id}ends`} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={length} y2={0}>
          <stop stopOpacity={0.42} />
          <stop offset={0.1} stopOpacity={0.06} />
          <stop offset={0.5} stopColor="#fff" stopOpacity={0.05} />
          <stop offset={0.86} stopOpacity={0.04} />
          <stop offset={1} stopOpacity={0.4} />
        </linearGradient>
        <linearGradient id={`${id}glass`} gradientUnits="userSpaceOnUse" x1={0} y1={height} x2={0} y2={1000}>
          <stop stopColor="#0f1720" />
          <stop offset={1} stopColor="#34475a" />
        </linearGradient>
        <filter id={`${id}soft`} x="-20%" y="-60%" width="140%" height="220%">
          <feGaussianBlur stdDeviation={14} />
        </filter>
        {/* Ends at the ground, which has a colour of its own. */}
        <filter id={`${id}shadow`} filterUnits="userSpaceOnUse" x={0} y={0} width={length} height={60}>
          <feGaussianBlur stdDeviation="26 9" />
        </filter>
      </defs>

      <ellipse cx={length / 2} cy={-2} rx={length / 2 - 60} ry={20} opacity={0.5} filter={url('shadow')} />
      {/* What is dark behind the wheels and below the sill. */}
      <path d={`M${axles[0]} ${sill - 24}H${axles[1]}V${sill + 90}H${axles[0]}Z${axles.map((x) => `M${x + rx} ${sill}V${wheel.radius}A${rx} ${wheel.arch} 0 0 1 ${x - rx} ${wheel.radius}V${sill}Z`).join('')}`} fill="#0a0d10" />
      {shape.windscreen && <path d={shape.windscreen} fill="#34475a" fillOpacity={0.45} />}
      {shape.behind && <path d={shape.behind} fill="#23282e" stroke="var(--car-edge)" strokeWidth={7} />}
      {shape.antenna && <path d={shape.antenna} fill={TRIM} />}

      <path d={outline} fill={paint} />
      <g clipPath={url('clip')}>
        <path d={`M0 0H${length}V${height}H0Z`} fill={url('light')} />
        <path d={`M0 0H${length}V${height}H0Z`} fill={url('ends')} />
        <g fill="none" stroke="#fff" filter={url('soft')}>
          <path d={shape.roof} strokeOpacity={0.34} strokeWidth={24} />
          <path d={shape.shoulder} strokeOpacity={0.5} strokeWidth={30} />
          <path d={shape.glow} strokeOpacity={0.2} strokeWidth={44} />
        </g>
        <path d={shape.crease} fill="none" stroke="#000" strokeOpacity={0.42} strokeWidth={9} />
        <path d={shape.crease} transform="translate(0 12)" fill="none" stroke="#fff" strokeOpacity={0.42} strokeWidth={8} />
        {shape.cladding && <path d={axles.map((x) => `M${x + rx} ${wheel.radius}A${rx} ${wheel.arch} 0 0 1 ${x - rx} ${wheel.radius}`).join('')} fill="none" stroke="#1a1f24" strokeWidth={shape.cladding} />}
        <path d={shape.dark} fill={TRIM} />
      </g>

      {shape.glass && <path d={shape.glass} fill="#0b0f13" />}
      {shape.panes && <path d={shape.panes} fill={url('glass')} />}
      <g fill="none" stroke="#000" strokeOpacity={0.5} strokeWidth={7} strokeLinejoin="round">
        <path d={shape.seams} />
        {shape.flap && <rect x={shape.flap[0]} y={shape.flap[1]} width={shape.flap[2]} height={shape.flap[3]} rx={30} strokeOpacity={0.34} />}
      </g>
      {shape.handles.map(([x, y, width]) => (
        <g key={x} stroke="#000" strokeOpacity={0.5} strokeWidth={6}>
          <rect x={x} y={y} width={width} height={34} rx={16} fill={paint} />
          <rect x={x} y={y} width={width} height={34} rx={16} fill="#fff" fillOpacity={0.16} />
        </g>
      ))}
      <path d={shape.tailLamp} fill="#7d0d12" />
      <path d={shape.headlamp} fill="#1a2027" />
      <g fill="none" strokeLinecap="round">
        <path d={shape.tailLight} stroke="#ff5a52" strokeWidth={13} />
        <path d={shape.daylight} stroke="#eef4f8" strokeWidth={15} />
        {shape.lines?.map(({ path, color, width }) => <path key={path} d={path} stroke={color} strokeWidth={width} />)}
      </g>
      <path d={shape.mirror} fill={shape.darkMirror ? '#23282e' : paint} />
      <path d={shape.mirror} fill="#fff" fillOpacity={0.14} stroke="#000" strokeOpacity={0.45} strokeWidth={6} />
      <path d={shape.mirrorFoot} fill={TRIM} />
      <path d={outline} fill="none" stroke="var(--car-edge)" strokeWidth={7} />
    </>
  );
}

interface CarDrawingProps {
  vehicle: Pick<Vehicle, 'model' | 'variant' | 'bodyType' | 'lengthMm' | 'colorName'>;
  style?: CSSProperties;
}

/**
 * Side view of a car in its own paint, standing on the lower edge. Its size is there before the drawing is.
 * The body is stretched to the length of the car; wheels and height stay as they are, like on real cars.
 */
export function CarDrawing({ vehicle, style }: CarDrawingProps) {
  const id = useId();
  const { body, length, height } = carSize(vehicle);
  const shape = useCarShape(body);
  const stretch = length / BODY_SIZES[body].length;
  return (
    <svg className="car" viewBox={`0 ${-height} ${length} ${height}`} style={style} aria-hidden="true">
      {shape && (
        <>
          <g transform={`scale(${stretch} -1)`}>
            <Body
              id={id}
              shape={shape}
              paint={paintColor(vehicle.colorName) ?? 'var(--control-border)'}
              rx={shape.wheel.arch / stretch}
              length={BODY_SIZES[body].length}
              height={height}
            />
          </g>
          <defs>
            <Wheel id={`${id}wheel`} wheel={shape.wheel} />
          </defs>
          {shape.axles.map((x) => (
            <use key={x} data-axle="" href={`#${id}wheel`} x={x * stretch} y={-shape.wheel.radius} />
          ))}
        </>
      )}
    </svg>
  );
}
