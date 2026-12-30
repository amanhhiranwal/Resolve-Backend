// Protection applied to every request.
import crypto from 'node:crypto';
import { config } from '../config/config.js';
import { forbidden } from '../utils/httpErrors.js';

// The only outside pages a course may show inside itself. runtime/blocks-content.js turns
// links to these sites into embeds; a test checks that the two lists agree.
export const EMBED_HOSTS = [
  'www.youtube-nocookie.com', 'player.vimeo.com', 'www.loom.com', 'www.tinkercad.com', 'sketchfab.com', 'scratch.mit.edu', 'docs.google.com'
];

// Tells the browser to run only this server's own scripts. The preview page has one inline
// script, allowed by a one-time value (nonce) that injected content can't guess.
export function securityHeaders(_req, res, next) {
  res.locals.nonce = crypto.randomBytes(16).toString('base64');
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'", `script-src 'self' 'nonce-${res.locals.nonce}'`, "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:", "media-src 'self' blob:", `frame-src 'self' ${EMBED_HOSTS.map((host) => 'https://' + host).join(' ')}`,
      "object-src 'none'", "base-uri 'none'",
      "form-action 'self'", "frame-ancestors 'self'"
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()'
  });
  if (config.secureCookies) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
}

// Refuses changes requested by another website using a signed-in person's cookie.
export function sameSiteOnly(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const sameHost = !origin || (URL.canParse(origin) && new URL(origin).host === req.get('host'));
  if (!sameHost || req.get('sec-fetch-site') === 'cross-site') throw forbidden('This request came from another website.');
  next();
}
