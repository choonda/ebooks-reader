'use client';

import * as React from 'react';
import { formatLocalDate } from '@/lib/stats/aggregate';

const HEARTBEAT_INTERVAL_MS = 30_000;
const IDLE_TIMEOUT_MS = 60_000;
const TICK_MS = 1_000;

interface UseReadingHeartbeatOptions {
  bookId: string;
  enabled: boolean;
}

/**
 * Visibility- and idle-aware reading heartbeat hook (FR-STAT-01):
 * - Accumulates active seconds while tab is visible and user interacted within 60s.
 * - Flushes delta seconds every 30s to POST /api/reading-sessions/heartbeat.
 * - Flushes remaining active seconds on tab hide / pagehide with keepalive: true.
 */
export function useReadingHeartbeat({
  bookId,
  enabled,
}: UseReadingHeartbeatOptions) {
  const lastActivityRef = React.useRef<number>(Date.now());
  const accumulatedSecRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (!enabled || !bookId) return;

    lastActivityRef.current = Date.now();
    accumulatedSecRef.current = 0;

    const markActive = () => {
      lastActivityRef.current = Date.now();
    };

    const flush = (useKeepalive: boolean) => {
      const delta = Math.min(120, Math.floor(accumulatedSecRef.current));
      if (delta < 1) return;
      accumulatedSecRef.current = 0;

      void fetch('/api/reading-sessions/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: useKeepalive,
        body: JSON.stringify({
          bookId,
          sessionDate: formatLocalDate(new Date()),
          deltaSeconds: delta,
        }),
      }).catch(() => {});
    };

    const tickTimer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastActivityRef.current > IDLE_TIMEOUT_MS) return;
      accumulatedSecRef.current += 1;
    }, TICK_MS);

    const heartbeatTimer = window.setInterval(() => {
      flush(false);
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flush(true);
      } else {
        markActive();
      }
    };

    const handlePageHide = () => {
      flush(true);
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'mousemove',
      'keydown',
      'wheel',
      'touchstart',
      'scroll',
    ];

    for (const evt of activityEvents) {
      window.addEventListener(evt, markActive, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(tickTimer);
      window.clearInterval(heartbeatTimer);
      flush(true);

      for (const evt of activityEvents) {
        window.removeEventListener(evt, markActive);
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [bookId, enabled]);
}
