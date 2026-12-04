import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../src/map/webgl', () => ({ supportsWebGL2: () => true }));
// MapLibre failing to create its context throws from MapView's effect; a failed chunk load throws on render.
vi.mock('../../src/map/MapView', () => ({
  default: function MapView() {
    throw new Error('GPUInitializationError');
  },
}));

import App from '../../src/App';

describe('when the map throws', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the plain no-map message, and About the data still opens', async () => {
    render(<App />);
    expect(await screen.findByText(/The map could not start/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'About the data' }));
    const dialog = document.querySelector('dialog.about');
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByRole('heading', { name: 'About the data', hidden: true })).toBeInTheDocument();
    expect(screen.getAllByText(/NASA/).length).toBeGreaterThan(0);
  });
});
