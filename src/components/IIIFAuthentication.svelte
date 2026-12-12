<script>
  import { approvedProvider, secureEndpoint } from '../lib/iiifSecurity';
  import AccessTokenSender from './AccessTokenSender.svelte';
  import NewBrowserWindow from './NewBrowserWindow.svelte';
  import WindowAuthenticationBar from './WindowAuthenticationBar.svelte';

  let {
    accessTokenServiceId,
    tokenServiceOrigins,
    authServiceId,
    confirm,
    description,
    failureDescription,
    failureHeader,
    features = 'centerscreen',
    handleAuthInteraction = () => {},
    header,
    isInteractive = true,
    label,
    logoutConfirm,
    logoutServiceId,
    openWindow,
    resetAuthenticationState = () => {},
    resolveAccessTokenRequest = () => {},
    resolveAuthenticationRequest = () => {},
    status = null,
    windowId,
    t = (key) => key,
    store,
    plugins = [],
  } = $props();

  const provider = $derived(approvedProvider(accessTokenServiceId, tokenServiceOrigins));
  const login = $derived.by(() => {
    const endpoint = secureEndpoint(authServiceId);
    if (!endpoint || endpoint.origin !== provider?.origin) return undefined;
    endpoint.searchParams.set('origin', window.origin);
    return endpoint.href;
  });

  function onReceiveAccessTokenMessage(payload) {
    resolveAccessTokenRequest(authServiceId, accessTokenServiceId, payload);
  }

  function defaultAuthBarProps() {
    return { authServiceId, hasLogoutService: Boolean(logoutServiceId), status, windowId };
  }

  function performLogout() {
    const logout = secureEndpoint(logoutServiceId);
    if (logout && logout.origin === provider?.origin) (openWindow || window.open.bind(window))(logout.href, '_blank', features);
    resetAuthenticationState({ authServiceId, tokenServiceId: accessTokenServiceId });
  }
</script>

{#if login || (authServiceId && status === 'failed')}
  {#if status === null}
    {#if isInteractive}
      <WindowAuthenticationBar
        {header}
        {description}
        {label}
        confirmButton={confirm}
        onConfirm={() => handleAuthInteraction(windowId, authServiceId)}
        {...defaultAuthBarProps()}
        {store}
        {plugins}
        {t}
      />
    {/if}
  {:else if status === 'cookie'}
    {#if isInteractive}
      <WindowAuthenticationBar
        {header}
        {description}
        {label}
        confirmButton={confirm}
        onConfirm={() => handleAuthInteraction(windowId, authServiceId)}
        {...defaultAuthBarProps()}
        {store}
        {plugins}
        {t}
      />
    {/if}
    <NewBrowserWindow
      name="_blank"
      url={login}
      {features}
      onClose={() => resolveAuthenticationRequest(authServiceId, accessTokenServiceId)}
    />
  {:else if status === 'token'}
    {#if isInteractive}
      <WindowAuthenticationBar
        {header}
        {description}
        {label}
        confirmButton={confirm}
        onConfirm={() => handleAuthInteraction(windowId, authServiceId)}
        {...defaultAuthBarProps()}
        {store}
        {plugins}
        {t}
      />
    {/if}
    {#key authServiceId}
      <AccessTokenSender handleAccessTokenMessage={onReceiveAccessTokenMessage} url={accessTokenServiceId} />
    {/key}
  {:else if status === 'failed'}
    <WindowAuthenticationBar
      header={failureHeader}
      description={failureDescription}
      confirmButton={t('retry')}
      onConfirm={() => handleAuthInteraction(windowId, authServiceId)}
      {...defaultAuthBarProps()}
      {store}
      {plugins}
      {t}
    />
  {:else if status === 'ok' && (isInteractive || logoutServiceId)}
    <WindowAuthenticationBar
      confirmButton={logoutConfirm || t('logout')}
      onConfirm={performLogout}
      {...defaultAuthBarProps()}
      {store}
      {plugins}
      {t}
    />
  {/if}
{/if}
