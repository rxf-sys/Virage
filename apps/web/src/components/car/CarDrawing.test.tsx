import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createQueryClient } from '../../lib/queryClient';
import { makeVehicle } from '../../test/mockApi';
import { CarDrawing } from './CarDrawing';
import { CarIcon } from './CarIcon';

afterEach(cleanup);

function show(picture: ReactElement) {
  const { container } = render(<QueryClientProvider client={createQueryClient()}>{picture}</QueryClientProvider>);
  return container.querySelector('svg')!;
}

const draw = (patch: Parameters<typeof makeVehicle>[0] = {}) => show(<CarDrawing vehicle={makeVehicle(patch)} />);

const drawn = async (svg: Element) => {
  await waitFor(() => expect(svg.querySelector('path')).not.toBeNull());
  return svg;
};

describe('CarDrawing', () => {
  it('has its size before the drawing is loaded, so that nothing moves', async () => {
    const svg = draw();
    expect(svg.querySelector('path')).toBeNull();
    expect(svg.getAttribute('viewBox')).toBe('0 -1442 4268 1442');
    await drawn(svg);
    expect(svg.getAttribute('viewBox')).toBe('0 -1442 4268 1442');
  });

  it('paints the body in the colour of the car, or in gray', async () => {
    expect((await drawn(draw({ colorName: 'Tornadorot' }))).querySelector('[fill="#b3261e"]')).not.toBeNull();
    cleanup();
    expect((await drawn(draw({ colorName: null }))).querySelector('[fill="var(--control-border)"]')).not.toBeNull();
  });

  it('gives a short car a shorter body on wheels that stay round', async () => {
    const axles = (svg: Element) => [...svg.querySelectorAll('[data-axle]')].map((wheel) => Math.round(Number(wheel.getAttribute('x'))));
    expect(axles(await drawn(draw()))).toEqual([762, 3388]);
    cleanup();
    const svg = await drawn(draw({ lengthMm: 2134 }));
    expect(svg.getAttribute('viewBox')).toBe('0 -1442 2134 1442');
    expect(axles(svg)).toEqual([381, 1694]);
    // The arch is an ellipse that the stretched body turns into a circle.
    expect(svg.querySelector('path[d*="A732 366"]')).not.toBeNull();
  });
});

describe('CarIcon', () => {
  it('shows the body of the car in its paint, whatever its length is', async () => {
    const svg = await drawn(show(<CarIcon vehicle={makeVehicle({ bodyType: 'van', lengthMm: 4878, colorName: 'Candyweiß' })} />));
    expect(svg.getAttribute('viewBox')).toBe('0 -1822 4408 1822');
    expect(svg.querySelector('[fill="#eceae4"]')).not.toBeNull();
    expect(svg.querySelectorAll('circle')).toHaveLength(2);
  });
});
