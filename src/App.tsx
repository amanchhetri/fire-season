import { useEffect, useState } from 'react';
import { boot } from './data/boot';
import { installKeyboard } from './input/keyboard';
import FireMap from './map/FireMap';
import { useFires } from './state/store';
import About from './ui/About';
import Filters from './ui/Filters';
import Readout from './ui/Readout';
import Stories from './ui/Stories';
import Timeline from './ui/Timeline';
import ViewControls from './ui/ViewControls';
import YearChips from './ui/YearChips';

export default function App() {
  const manifestError = useFires((s) => s.manifestError);
  const comparing = useFires((s) => s.compare !== null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  useEffect(() => {
    void boot();
    return installKeyboard();
  }, []);

  return (
    <div className="app">
      <main className="stage">
        <FireMap />
        <aside className="panel" aria-label="Controls">
          <div className="panel-top">
            <header className="masthead">
              <h1>Fire Season</h1>
              <p className="dek">Every fire detection a NASA satellite recorded over India, 2012 to 2025.</p>
            </header>
            {manifestError && (
              <p className="error" role="alert">
                Could not load the data index ({manifestError}). Reload the page to try again.
              </p>
            )}
            <Readout />
            <button
              type="button"
              className="sheet-toggle"
              aria-expanded={sheetOpen}
              aria-controls="controls-sheet"
              onClick={() => setSheetOpen((o) => !o)}
            >
              {sheetOpen ? 'Hide controls' : 'Controls'}
            </button>
          </div>
          <div id="controls-sheet" className="sheet" data-open={sheetOpen}>
            <div className="sheet-stories">
              <Stories onPick={() => setSheetOpen(false)} />
            </div>
            <div className="sheet-side">
              <Filters />
              <ViewControls />
              {!comparing && <YearChips />}
              <footer className="credit">
                <button type="button" className="about-open" onClick={() => setAboutOpen(true)}>
                  About the data
                </button>
                <p>
                  Detections:{' '}
                  <a href="https://www.earthdata.nasa.gov/data/tools/firms" target="_blank" rel="noreferrer">
                    NASA FIRMS
                  </a>
                  , VIIRS 375 m
                </p>
              </footer>
            </div>
          </div>
        </aside>
      </main>
      <Timeline />
      <About open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
