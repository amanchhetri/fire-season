import { render, screen } from '@testing-library/react';
import { encodeIntensity } from '../../src/data/codec';
import { useFires } from '../../src/state/store';
import ColorKey, { KEY_TICKS } from '../../src/ui/ColorKey';

const initial = useFires.getState();
beforeEach(() => useFires.setState(initial, true));

describe('ColorKey', () => {
  it('explains the ember scale as intensity, with MW marks placed by the same log scale as the data', () => {
    render(<ColorKey />);
    expect(screen.getByText(/weaker/i)).toBeInTheDocument();
    expect(screen.getByText(/stronger/i)).toBeInTheDocument();
    expect(screen.getByText(/brighter where detections overlap/i)).toBeInTheDocument();
    for (const t of KEY_TICKS) {
      const tick = screen.getByText(t.label);
      expect(tick.style.left).toBe(`${(encodeIntensity(t.mw) / 255) * 100}%`);
    }
  });

  it('names the two years by colour when comparing', () => {
    useFires.setState({ compare: { a: 2025, b: 2016 } });
    render(<ColorKey />);
    expect(screen.getByText('2025')).toBeInTheDocument();
    expect(screen.getByText('2016')).toBeInTheDocument();
    expect(screen.getByText(/both years/i)).toBeInTheDocument();
  });
});
