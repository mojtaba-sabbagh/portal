'use client';

import { useEffect } from 'react';

/**
 * The panel header and the welcome line read the display name from
 * localStorage. The server layout already authenticated the session, so this
 * just mirrors it into the browser for display.
 */
export default function AdminNameSync({ name }: { name: string }) {
  useEffect(() => {
    try {
      localStorage.setItem('adminName', name);
    } catch {
      // Storage can be unavailable (private mode); display-only, safe to ignore.
    }
  }, [name]);

  return null;
}
