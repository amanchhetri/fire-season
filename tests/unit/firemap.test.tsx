import { render, screen } from '@testing-library/react';

vi.mock('../../src/map/webgl', () => ({ supportsWebGL2: () => false }));

import FireMap from '../../src/map/FireMap';

describe('FireMap without WebGL2', () => {
  it('shows a plain message instead of the map', () => {
    render(<FireMap />);
    expect(screen.getByRole('alert')).toHaveTextContent(/WebGL 2/);
  });
});
