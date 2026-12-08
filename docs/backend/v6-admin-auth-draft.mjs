// Staging Cloudflare Access identity adapter. No login provider is configured here.
// verifyJwt must cryptographically verify signature against pinned issuer JWKS,
// allow only RS256, and enforce issuer, audience, expiration and not-before.
export function makeAdminVerifier({verifyJwt,issuer,audience,allowedSubjects}){
 if(typeof verifyJwt!=='function'||typeof issuer!=='string'||!issuer.startsWith('https://')||!audience||!Array.isArray(allowedSubjects)||!allowedSubjects.length||allowedSubjects.some(s=>typeof s!=='string'||!s))throw Error('invalid auth configuration');
 const allowed=new Set(allowedSubjects);
 return async request=>{
  const token=request.headers.get('Cf-Access-Jwt-Assertion');
  if(typeof token!=='string'||token.length>16384||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))return null;
  try{
   const claims=await verifyJwt(token,{issuer,audience,algorithms:['RS256']});
   const now=Math.floor(Date.now()/1000);
   if(!claims||claims.iss!==issuer||!(Array.isArray(claims.aud)?claims.aud:[claims.aud]).includes(audience)||!Number.isFinite(claims.exp)||claims.exp<=now||claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)||!allowed.has(claims.sub))return null;
   return {verified:true,role:'admin',subject:claims.sub};
  }catch{return null}
 };
}
// Never trust email headers, browser roles or decoded unsigned JWTs.
// Production requires actual JWT verifier, Access policy/MFA, direct Worker origin protection,
// CSRF/origin checks for writes, session expiry and audit logging without secrets.
