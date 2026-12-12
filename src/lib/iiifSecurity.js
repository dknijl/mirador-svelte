/** Authentication endpoints must be absolute, credential-free HTTPS URLs. */
export function secureEndpoint(value) {
  if (typeof value !== 'string' || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password && !url.hash ? url : undefined;
}

export function approvedProvider(serviceId, mapping) {
  const provider = secureEndpoint(serviceId);
  if (!provider || !mapping || !Object.hasOwn(mapping, serviceId)) return undefined;
  const origins = mapping[serviceId];
  if (!Array.isArray(origins) || !origins.length) return undefined;
  return origins.every(
    (origin) => typeof origin === 'string' && !origin.includes('*') && secureEndpoint(origin)?.origin === origin,
  )
    ? provider
    : undefined;
}

export function canAuthorize(serviceId, resource, mapping) {
  const provider = approvedProvider(serviceId, mapping);
  const target = secureEndpoint(resource);
  if (!provider || !target) return false;
  return mapping[serviceId].includes(target.origin);
}

export function validToken(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._~+/-]+=*$/.test(value);
}

export function allowedResource(value, origins) {
  if (typeof value !== 'string' || !value) return false;
  if (value.startsWith('data:image/')) return true;
  if (!URL.canParse(value, document.baseURI)) return origins === undefined && /^[a-z0-9_./-]+$/i.test(value);
  const target = new URL(value, document.baseURI);
  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) return false;
  return origins === undefined || (Array.isArray(origins) && origins.includes(target.origin));
}

/** Apply host policy after preprocessors, keeping IIIF credentials out of the hooks. */
export function requestOptions(url, options, requests, token) {
  const target = new URL(url, document.baseURI);
  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) {
    throw new Error('Invalid IIIF resource URL');
  }
  const { allowedOrigins, credentialOrigins } = requests;
  if (!allowedResource(url, allowedOrigins)) {
    throw new Error('IIIF resource origin is not allowed');
  }
  const trusted = target.protocol === 'https:' && Array.isArray(credentialOrigins) && credentialOrigins.includes(target.origin);
  const headers = new Headers(options.headers);
  const result = { ...options, headers, referrerPolicy: 'no-referrer' };
  if (!trusted) {
    // Hooks can use arbitrary header names for secrets. Public IIIF reads need only negotiation headers.
    for (const name of [...headers.keys()]) {
      if (!['accept', 'accept-language'].includes(name.toLowerCase())) headers.delete(name);
    }
    delete result.body;
    delete result.method;
    result.credentials = 'omit';
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (token || trusted || allowedOrigins !== undefined) result.redirect = 'error';
  return result;
}
