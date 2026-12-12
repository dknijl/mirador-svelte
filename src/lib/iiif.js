import { Utils } from 'manifesto.js';
import { allowedResource, canAuthorize, secureEndpoint } from './iiifSecurity';

/** @returns an IIIF image service for the given resource */
export function getIiifResourceImageService(resource) {
  return resource
    .getServices()
    .find(
      (service) =>
        (service.getProfile && Utils.isImageProfile(service.getProfile() || '')) ||
        Utils.isImageServiceType(service.getIIIFResourceType() || ''),
    );
}

/** Bind the provider to the requested image service, never the id returned in degraded metadata. */
export function approvedTokenService(service, imageId, config) {
  const token =
    Utils.getService(service, 'http://iiif.io/api/auth/1/token') || Utils.getService(service, 'http://iiif.io/api/auth/0/token');
  if (!token || !canAuthorize(token.id, imageId, config.auth?.tokenServiceOrigins)) return undefined;
  if (secureEndpoint(service.id)?.origin !== secureEndpoint(token.id).origin) return undefined;
  return allowedResource(imageId, config.requests?.allowedOrigins) ? token : undefined;
}
