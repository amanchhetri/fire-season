import { useEffect } from 'react';
import { boot } from './data/boot';
import { installKeyboard } from './input/keyboard';
import FireMap from './map/FireMap';
import { useFires } from './state/store';
import Filters from './ui/Filters';
import Readout from './ui/Readout';
import Stories from './ui/Stories';
import Timeline from './ui/Timeline';
import YearChips from './ui/YearChips';

export default function App() {
  const manifestError = useFires((s) => s.manifestError);
  useEffect(() => {
    void boot();
    return installKeyboard();
  }, []);

  return (
    <div className="app">
      <main className="stage">
        <FireMap />
      </main>
      <aside className="panel" aria-label="Controls">
        <header className="masthead">
          <h1>Fire Season</h1>
          <p className="dek">Every fire detection a NASA satellite recorded over India since 2012.</p>
        </header>
        {manifestError && (
          <p className="error" role="alert">
            Could not load the data index ({manifestError}). Reload the page to try again.
          </p>
        )}
        <Readout />
        <Stories />
        <Filters />
        <YearChips />
      </aside>
      <Timeline />
    </div>
  );
}
