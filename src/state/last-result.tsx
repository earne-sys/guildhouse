import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import type { ClaimResult, ContractResult } from '@/api/schemas';

/** The outcome shown on the result screen after collecting or delivering. */
export type LastResult = { kind: 'activity'; result: ClaimResult } | { kind: 'contract'; result: ContractResult };

interface LastResultState {
  last: LastResult | null;
  setLast: (r: LastResult | null) => void;
}

const LastResultContext = createContext<LastResultState>({ last: null, setLast: () => {} });

export function LastResultProvider({ children }: { children: ReactNode }) {
  const [last, setLast] = useState<LastResult | null>(null);
  const value = useMemo(() => ({ last, setLast }), [last]);
  return <LastResultContext.Provider value={value}>{children}</LastResultContext.Provider>;
}

export const useLastResult = () => useContext(LastResultContext);
