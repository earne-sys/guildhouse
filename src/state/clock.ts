import { useEffect, useState } from 'react';

/**
 * The server's clock is the only one that counts. Every state response
 * carries `server_now`; we keep the offset to the device clock so countdowns
 * stay right even if the phone's clock is wrong.
 */
let offsetMs = 0;

export function syncClock(serverNowIso: string): void {
  const server = Date.parse(serverNowIso);
  if (!Number.isNaN(server)) offsetMs = server - Date.now();
}

export const serverNow = (): number => Date.now() + offsetMs;

/** Server time in ms, re-rendering every `tickMs`. */
export function useServerNow(tickMs = 1000): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now;
}
