import type { CSSProperties } from 'react';
import { sealColor, splitPlate } from '../lib/plate';

interface LicensePlateProps {
  plate: string;
  /** Day of the next general inspection. As on the road, its year decides the colour of the seal. */
  inspection?: string;
  small?: boolean;
}

export function LicensePlate({ plate, inspection, small }: LicensePlateProps) {
  const [district, rest] = splitPlate(plate);
  const [year = '', month = ''] = inspection?.split('-') ?? [];
  return (
    <span role="img" aria-label={`Kennzeichen ${plate}`} title={inspection && `HU bis ${month}/${year}`} className={small ? 'plate plate--small' : 'plate'}>
      {district}
      {rest && (
        <>
          <i className="plate__seal" style={{ '--seal': inspection && sealColor(Number(year)) } as CSSProperties} />
          {rest}
        </>
      )}
    </span>
  );
}
