import { useEffect, useRef } from 'react';

const FIRMS_URL = 'https://www.earthdata.nasa.gov/data/tools/firms';
const DISCLAIMER_URL = 'https://www.earthdata.nasa.gov/data/projects/lance/disclaimer';
const DOWNLOAD_URL = 'https://firms.modaps.eosdis.nasa.gov/country/';

type Props = { open: boolean; onClose: () => void };

/** The "About the data" dialog. Its text stays in the page while closed, so it is there even without WebGL. */
export default function About({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="about"
      aria-labelledby="about-title"
      onClose={onClose}
      onClick={(e) => {
        // A backdrop click lands on the dialog element but outside its box. Clicks inside the box,
        // including on a scrollbar or padding, keep it open.
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!inside) onClose();
      }}
    >
      <div className="about-body">
        <header className="about-head">
          <h2 id="about-title">About the data</h2>
          <button type="button" className="about-close" onClick={onClose} aria-label="Close About the data">
            Close
          </button>
        </header>

        <h3>What a point is</h3>
        <p>
          Each point is a detection: one satellite pixel, about 375 m across, that read as unusually hot during one pass
          overhead. It is not one fire. A large fire shows up as many points side by side, and a fire that burns for
          days is detected again on every pass.
        </p>

        <h3>What the satellite misses</h3>
        <p>
          The satellite crosses India in the early afternoon and again after midnight, so burning that starts and ends
          in the late afternoon goes unseen. It cannot see through cloud, so June to September, the monsoon months, are
          heavily under-counted. A quiet monsoon on the timeline means cloud, not a season without burning.
        </p>
        <p>The newest months may be provisional and can change when NASA reprocesses them.</p>

        <h3>Source</h3>
        <p>
          VIIRS 375 m active fire detections from the Suomi NPP satellite, from NASA's Fire Information for Resource
          Management System (FIRMS), in the{' '}
          <a href={DOWNLOAD_URL} target="_blank" rel="noreferrer">
            yearly country files for India
          </a>
          , 2012 to 2025. Dates and times are in India Standard Time. Industry groups static hot sources such as gas
          flares and furnaces, plus the rare volcano and offshore detection. Intensity is fire radiative power, in
          megawatts.
        </p>
        <p>The base map draws no international boundaries. The detections trace the country on their own.</p>

        <h3>Acknowledgement</h3>
        <p className="ack">
          We acknowledge the use of data and/or imagery from NASA's Fire Information for Resource Management System
          (FIRMS) (
          <a href={FIRMS_URL} target="_blank" rel="noreferrer">
            https://www.earthdata.nasa.gov/data/tools/firms
          </a>
          ), part of NASA's Earth Science Data and Information System (ESDIS).
        </p>
        <p>
          The data is provided as is. Read{' '}
          <a href={DISCLAIMER_URL} target="_blank" rel="noreferrer">
            NASA's disclaimer for FIRMS and LANCE data
          </a>
          .
        </p>

        <h3>How it stays fast</h3>
        <p>
          Each year is packed at 8 bytes a detection, decoded off the main thread and handed to the graphics card once;
          moving a control only changes the few numbers the graphics card filters by, so nothing is rebuilt.
        </p>
      </div>
    </dialog>
  );
}
