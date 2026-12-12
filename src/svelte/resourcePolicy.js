import { getContext } from 'svelte';
import { getRequestsConfig } from '../state/selectors/config';
import { viewerContext } from './viewerContext';
import { allowedResource } from '../lib/iiifSecurity';

/** Resolve the owning viewer's current policy, including when multiple viewers share a page. */
export function useResourcePolicy() {
  const viewer = getContext(viewerContext);
  function requests() {
    return getRequestsConfig(viewer?.()?.state);
  }
  return {
    requests,
    allows: (url) => allowedResource(url, requests().allowedOrigins),
  };
}
