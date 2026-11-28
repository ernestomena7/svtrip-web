// @vitest-environment jsdom
// Feature 026 (US3): the eye glyphs exist in the shared line set both surfaces read.
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { Icon } from '../src/Icon';

afterEach(cleanup);

describe('Icon — the show/hide password glyphs', () => {
  it.each(['eye', 'eye-off'] as const)('%s draws something', (name) => {
    const { container } = render(<Icon name={name} />);
    const svg = container.querySelector('svg')!;
    expect(svg).not.toBeNull();
    expect(svg.innerHTML.length).toBeGreaterThan(20);
  });

  it('keeps the design system anatomy: 24x24, 2px stroke, round caps', () => {
    const { container } = render(<Icon name="eye" />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('stroke-width')).toBe('2');
    expect(svg.getAttribute('stroke-linecap')).toBe('round');
  });

  it('eye and eye-off are different drawings', () => {
    const a = render(<Icon name="eye" />).container.innerHTML;
    cleanup();
    const b = render(<Icon name="eye-off" />).container.innerHTML;
    expect(a).not.toBe(b);
  });
});
