'use client'

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

// Dispatched by the sidebar / palette right before router.push so the bar can start immediately
// (in dev a route can take a while to compile) and finish when the pathname actually changes.
export const NAV_START_EVENT = 'app:nav-start';

export default function RouteProgress() {
  const pathname = usePathname();
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstRun = useRef(true);

  function stopTimers() {
    if (ticker.current) clearInterval(ticker.current);
    if (safety.current) clearTimeout(safety.current);
    ticker.current = null;
    safety.current = null;
  }

  function finish() {
    stopTimers();
    setWidth(100);
    setTimeout(() => { setVisible(false); setWidth(0); }, 280);
  }

  useEffect(() => {
    function start() {
      stopTimers();
      setVisible(true);
      setWidth(8);
      // creeps toward 90% so it always looks alive, never completes on its own
      ticker.current = setInterval(() => setWidth(w => w + (90 - w) * 0.1), 180);
      // if the push never changes the path (same page, blocked redirect) don't hang forever
      safety.current = setTimeout(finish, 10000);
    }
    window.addEventListener(NAV_START_EVENT, start);
    return () => { window.removeEventListener(NAV_START_EVENT, start); stopTimers(); };
  }, []);

  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    finish();
  }, [pathname]);

  return (
    <div
      aria-hidden
      className="fixed top-0 left-0 right-0 z-[110] h-[3px] pointer-events-none"
      style={{ opacity: visible ? 1 : 0, transition: 'opacity 0.25s ease' }}
    >
      <div
        className="h-full rounded-r-full bg-gradient-to-r from-stone-700 via-amber-500 to-amber-400"
        style={{ width: `${width}%`, transition: 'width 0.2s ease-out', boxShadow: '0 0 8px rgba(245, 158, 11, 0.6)' }}
      />
    </div>
  );
}
