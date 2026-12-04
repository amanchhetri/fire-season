import { useEffect } from 'react';
import { boot } from './data/boot';
import FireMap from './map/FireMap';
import { useFires } from './state/store';

export default function App() {
  const loaded = useFires((s) =>
    Object.values(s.years).reduce((n, y) => n + (y.status === 'ready' ? y.buffers.length : 0), 0),
  );
  useEffect(() => {
    void boot();
  }, []);
  return (
    <main className="app">
      <FireMap />
      <p className="readout" data-testid="loaded-count">
        {loaded}
      </p>
    </main>
  );
}
