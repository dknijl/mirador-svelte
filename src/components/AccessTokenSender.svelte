<script>
  import { v4 as uuid } from 'uuid';
  import { secureEndpoint, validToken } from '../lib/iiifSecurity';
  import IIIFIFrameCommunication from './IIIFIFrameCommunication.svelte';

  let { handleAccessTokenMessage, url = undefined } = $props();

  const request = $derived.by(() => {
    const endpoint = secureEndpoint(url);
    if (!endpoint) return undefined;
    const messageId = uuid();
    endpoint.searchParams.set('origin', window.origin);
    endpoint.searchParams.set('messageId', messageId);
    let pending = true;
    function finish(payload) {
      if (!pending) return;
      pending = false;
      handleAccessTokenMessage(payload);
    }
    function receive({ data }) {
      if (!data || data.messageId !== messageId) return;
      if (typeof data.error === 'string' && data.error && data.accessToken === undefined) {
        finish({ error: data.error, messageId });
        return;
      }
      if (!validToken(data.accessToken) || data.error !== undefined) return;
      const { accessToken, expiresIn } = data;
      if (expiresIn !== undefined && (!Number.isSafeInteger(expiresIn) || expiresIn <= 0)) return;
      finish({ accessToken, messageId, ...(expiresIn === undefined ? {} : { expiresIn }) });
    }
    return { src: endpoint.href, receive, finish };
  });

  $effect(() => {
    const active = request;
    if (!active) return undefined;
    const timer = setTimeout(() => active.finish({ error: 'timeout' }), 60_000);
    return () => clearTimeout(timer);
  });
</script>

{#if request}
  {#key request.src}
    <IIIFIFrameCommunication src={request.src} title="AccessTokenSender" handleReceiveMessage={request.receive} />
  {/key}
{/if}
