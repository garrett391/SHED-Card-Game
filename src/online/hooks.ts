/**
 * Small things the online screens share.
 */
import { useEffect, useState } from 'react';
import { useOnlineStore } from './onlineStore';
import { findSeat, SavedSeat } from './savedSeat';

/**
 * Keep the screen on while `on`. A phone that locks itself drops off the
 * table, and if it's the host's, the game stops for everyone. Browsers
 * that can't do it just don't.
 */
export function useKeepAwake(on: boolean): void {
  useEffect(() => {
    if (!on || !globalThis.navigator?.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const take = () => {
      if (document.hidden) return;
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (over) l.release();
          else lock = l;
        },
        () => {}, // low battery, say
      );
    };
    take();
    // The browser lets go of it whenever the page is out of sight.
    document.addEventListener('visibilitychange', take);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', take);
      lock?.release();
    };
  }, [on]);
}

/** Have we been waiting for the same thing this long? By default, long
 *  enough that whoever it's up to might not be there. */
export function useLongWait(what: string, ms = 30_000): boolean {
  const [stuckOn, setStuckOn] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setStuckOn(what), ms);
    return () => clearTimeout(timer);
  }, [what]);
  return stuckOn === what;
}

/** The online table this device is at, or could go back to. */
export function useMyTable(): { code: string; hosting: boolean } | null {
  const status = useOnlineStore((s) => s.status);
  const code = useOnlineStore((s) => s.code);
  const hosting = useOnlineStore((s) => s.hosting);
  const [saved, setSaved] = useState<SavedSeat | null>(null);
  useEffect(() => {
    if (status !== 'off') return;
    let asking = true;
    findSeat().then((seat) => {
      if (asking) setSaved(seat && !seat.left ? seat : null);
    });
    return () => {
      asking = false;
    };
  }, [status]);
  if (status !== 'off') return code ? { code, hosting } : null;
  return saved && { code: saved.code, hosting: !!saved.hosting };
}
