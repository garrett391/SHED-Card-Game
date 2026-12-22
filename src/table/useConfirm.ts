import { useState } from 'react';
import { useAutoClear } from './useAutoClear';

/**
 * For a button that can't be taken back: the first tap arms it for a few
 * seconds (say so on the button), and a second one goes ahead.
 */
export function useConfirm(act: () => void): { armed: boolean; press: () => void } {
  const [armed, setArmed] = useState(false);
  useAutoClear(armed, () => setArmed(false), 4000);
  return {
    armed,
    press: () => {
      setArmed(!armed);
      if (armed) act();
    },
  };
}
