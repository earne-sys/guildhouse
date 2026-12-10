import { Redirect } from 'expo-router';

import { Loading } from '@/components/misc';
import { ErrorScreen } from '@/components/ErrorScreen';
import { isConfigured } from '@/lib/env';
import { useGameState } from '@/state/game';
import { useSession } from '@/state/session';

/** Sends the player to the right place: setup, sign-in, character creation, a path, or the game. */
export default function Index() {
  const { session, ready } = useSession();
  const state = useGameState();

  if (!isConfigured) return <Redirect href="/setup" />;
  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/welcome" />;
  if (state.isPending) return <Loading />;
  if (state.error) return <ErrorScreen error={state.error} onRetry={() => void state.refetch()} />;
  if (!state.data.character) return <Redirect href="/create-character" />;
  // Characters from before paths choose one before they carry on.
  if (state.data.character.primary_path === null) return <Redirect href="/choose-path" />;
  return <Redirect href="/adventure" />;
}
