// Draft helpers only. No deployed routes, credentials or customer data.
export function quoteOmakase(distanceM, plan) {
  if (!['omakase','charter'].includes(plan)) throw new Error('invalid plan');
  if (!Number.isSafeInteger(distanceM) || distanceM < 0) throw new Error('invalid distance');
  if (plan === 'charter' || distanceM >= 35000) return {type:'manual',yen:null};
  return {type:'estimate',yen:1280+Math.round(distanceM/10)};
}
export function createTrackingToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), b=>b.toString(16).padStart(2,'0')).join('');
}
export async function hashTrackingToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('invalid token');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export function privateHeaders() {
  return {'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
}
export function requireAdmin(verifiedIdentity) {
  // Caller MUST verify issuer, audience, signature and expiry using trusted server-side configuration.
  if (verifiedIdentity?.verified !== true || verifiedIdentity.role !== 'admin' || typeof verifiedIdentity.subject !== 'string' || !verifiedIdentity.subject) throw new Error('forbidden');
  return verifiedIdentity.subject;
}
