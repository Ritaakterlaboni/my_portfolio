import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  DEFAULT_GITHUB_PROFILE_URL,
  githubProfileStore,
} from '../services/githubUiState.js';

export function useGitHubProfile({ autoFetch = true } = {}) {
  const snapshot = useSyncExternalStore(
    githubProfileStore.subscribe,
    githubProfileStore.getSnapshot,
    githubProfileStore.getSnapshot
  );

  useEffect(() => {
    if (autoFetch && snapshot.status === 'idle') {
      void githubProfileStore.load();
    }
  }, [autoFetch, snapshot.status]);

  const retry = useCallback(() => githubProfileStore.retry(), []);

  return {
    ...snapshot,
    safeProfileUrl: snapshot.profile?.profileUrl ?? DEFAULT_GITHUB_PROFILE_URL,
    retry,
  };
}
