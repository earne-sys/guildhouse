import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';

import { isConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';

interface SessionState {
  session: Session | null;
  /** False until the stored session has been read. */
  ready: boolean;
}

const SessionContext = createContext<SessionState>({ session: null, ready: false });

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ session: null, ready: !isConfigured });
  const userId = useRef<string | null>(null);

  useEffect(() => {
    if (!isConfigured) return;
    const apply = (session: Session | null) => {
      const nextUser = session?.user.id ?? null;
      // A different player (or nobody) means none of the cached game data applies any more.
      if (nextUser !== userId.current) queryClient.clear();
      userId.current = nextUser;
      setState({ session, ready: true });
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
