import { readFileSync } from 'node:fs';

it('enforces the public viewer CSP across Netlify routes', () => {
  const config = readFileSync('netlify.toml', 'utf8');
  const headers = config.split('[[headers]]').find((block) => /^\s*for\s*=\s*"\/\*"/m.test(block));
  const policy = headers?.match(/^\s*Content-Security-Policy\s*=\s*"([^"]+)"/m)?.[1];
  expect(policy).toBeDefined();
  const directives = Object.fromEntries(
    policy.split(';').map((rule) => {
      const [name, ...sources] = rule.trim().split(/\s+/);
      return [name, sources];
    }),
  );
  expect(directives).toMatchObject({
    'default-src': ["'none'"],
    'script-src': ["'self'"],
    'base-uri': ["'none'"],
    'object-src': ["'none'"],
    'form-action': ["'none'"],
    'frame-src': ["'self'"],
    'frame-ancestors': ["'self'"],
    'connect-src': ["'self'", 'https:'],
    'img-src': ["'self'", 'https:', 'data:', 'blob:'],
    'media-src': ["'self'", 'https:', 'blob:'],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
  });
});
