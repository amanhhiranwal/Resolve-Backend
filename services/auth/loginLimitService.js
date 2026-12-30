// Slows down password guessing: after too many wrong tries, sign-in pauses for a while.
import { HttpError } from '../../utils/httpErrors.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_ACCOUNT = 5;
const MAX_PER_ADDRESS = 30;
const failures = new Map(); // key -> { count, since }

function recent(key) {
  const entry = failures.get(key);
  if (entry && Date.now() - entry.since > WINDOW_MS) { failures.delete(key); return 0; }
  return entry?.count || 0;
}
const accountKey = (req, email) => `account ${req.ip} ${email}`;
const addressKey = (req) => `address ${req.ip}`;

// Counts a try before the password is checked, because checking is slow and many tries can arrive
// together. Returns a function to call if the password was right, which takes the count back.
export function startLoginTry(req, email) {
  if (recent(accountKey(req, email)) >= MAX_PER_ACCOUNT || recent(addressKey(req)) >= MAX_PER_ADDRESS) {
    throw new HttpError(429, 'Too many wrong passwords. Wait 15 minutes, then try again.');
  }
  if (failures.size > 5000) for (const key of failures.keys()) recent(key); // forget old entries
  for (const key of [accountKey(req, email), addressKey(req)]) {
    const count = recent(key);
    failures.set(key, { count: count + 1, since: count ? failures.get(key).since : Date.now() });
  }
  return function passwordWasRight() {
    failures.delete(accountKey(req, email));
    if (recent(addressKey(req))) failures.get(addressKey(req)).count -= 1;
  };
}
