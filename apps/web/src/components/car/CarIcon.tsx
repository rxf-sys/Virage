import { BODY_SIZES, bodyOf } from '../../lib/bodies';
import { paintColor } from '../../lib/paint';
import type { Vehicle } from '../../lib/types';
import { outlineOf } from './shapes/outline';
import { useCarShape } from './useCarShape';

const GRAY = '#7d8790';

/** The body of a car in its paint, small enough to stand in front of its name. */
export function CarIcon({ vehicle }: { vehicle: Pick<Vehicle, 'model' | 'variant' | 'bodyType' | 'colorName'> }) {
  const body = bodyOf(vehicle);
  const shape = useCarShape(body);
  const { length, height } = BODY_SIZES[body];
  return (
    <svg className="car-icon" width={40} height={17} viewBox={`0 ${-height} ${length} ${height}`} preserveAspectRatio="xMidYMax" aria-hidden="true">
      {shape && (
        <g transform="scale(1 -1)">
          <path d={`${shape.behind ?? ''}${shape.windscreen ?? ''}`} fill={GRAY} />
          <path d={outlineOf(shape)} fill={paintColor(vehicle.colorName) ?? 'var(--control-border)'} stroke="var(--car-edge)" vectorEffect="non-scaling-stroke" />
          {shape.glass && <path d={shape.glass} fill="#0b0f13" fillOpacity={0.72} />}
          {shape.axles.map((x) => (
            <circle key={x} cx={x} cy={shape.wheel.radius} r={shape.wheel.radius - 20} fill={GRAY} />
          ))}
        </g>
      )}
    </svg>
  );
}
