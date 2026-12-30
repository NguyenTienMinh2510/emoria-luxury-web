import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { prepareShowcaseFrames } from '../services/showcaseFrames.js';

// `at` is the moment (seconds) the light reaches this panel, so neighbours swell one after another.
const Panel = ({ at = 0, className }) => <div className={`skeleton-block ${className}`} style={{ '--at': `${at}s` }} />;

export default function PageSkeleton({ home = false, nav = false }) {
  // Home frames start downloading while the system check is still running.
  useEffect(() => { if (home) prepareShowcaseFrames(); }, [home]);
  return (
    <div data-page-skeleton aria-busy="true" className="relative min-h-screen overflow-hidden bg-dark-950">
      <p role="status" className="sr-only">Đang tải trang</p>
      <div aria-hidden="true" className="space-y-4 p-3 sm:space-y-5 sm:p-5">
        {nav ? <Panel className="mx-auto h-14 max-w-[1216px] rounded-2xl" /> : <div className="h-14" />}
        {home && (
          <>
            {/* Logo, slogan and sign-in links above; the pendant stage below. */}
            <div className="flex h-[calc(100svh-6.5rem)] min-h-[480px] flex-col gap-4 sm:gap-5">
              <Panel at={0.05} className="mx-auto h-32 w-[88%] max-w-[700px] shrink-0 rounded-3xl" />
              <div className="min-h-0 flex-1">
                <Panel at={0.2} className="mx-auto mt-7 h-64 w-52 rounded-3xl md:mt-0 md:aspect-[4/5] md:h-[78%] md:w-auto" />
              </div>
            </div>
            <div className="flex flex-col gap-4 sm:gap-5 lg:h-[70vh] lg:flex-row">
              <Panel at={0.15} className="h-80 rounded-3xl lg:h-full lg:flex-1" />
              <Panel at={0.4} className="h-80 rounded-3xl lg:h-full lg:flex-1" />
            </div>
          </>
        )}
        {home ? (
          <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {[0.1, 0.25, 0.4, 0.55].map(at => <Panel key={at} at={at} className="h-72 rounded-3xl lg:h-[60vh]" />)}
          </div>
        ) : (
          // Same panels as the memory page, so its own skeleton takes over without a jump.
          <div className="mx-auto max-w-5xl space-y-5 px-1 sm:px-6">
            <Panel className="h-20 rounded-2xl" />
            <Panel at={0.15} className="h-[55vh] rounded-3xl" />
            <Panel at={0.3} className="h-[40vh] rounded-3xl" />
          </div>
        )}
      </div>
    </div>
  );
}

export function HomeSkeletonGate({ children }) {
  const sequence = prepareShowcaseFrames();
  const { ready, failed } = useSyncExternalStore(sequence.subscribe, sequence.getSnapshot, sequence.getSnapshot);
  // Once open, a retry inside the showcase must not hide the page again.
  const opened = useRef(false);
  opened.current ||= ready || failed;
  // Returning to an already loaded home shows it directly, without a skeleton to fade from.
  const [covered, setCovered] = useState(() => !opened.current);
  return (
    <div className="relative">
      {opened.current && <div className={covered ? 'page-fade-in' : undefined}>{children}</div>}
      {covered && (
        // Above the fixed navbar (z-50), so the toolbar loads and fades in together with the page.
        <div className={`z-[55] ${opened.current ? 'page-fade-out absolute inset-0 overflow-hidden pointer-events-none' : 'relative'}`}
          onAnimationEnd={event => { if (event.target === event.currentTarget) setCovered(false); }}>
          <PageSkeleton nav home />
        </div>
      )}
    </div>
  );
}
