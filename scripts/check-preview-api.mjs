import { isLocalHost } from '../src/lib/api-url.ts';

// EAS preview/store builds must never bake a developer's local server address into the app.
if (!process.env.EAS_BUILD_PROFILE || ['preview', 'beta'].includes(process.env.EAS_BUILD_PROFILE)) {
  let url;
  try { url = new URL(process.env.EXPO_PUBLIC_API_URL || ''); } catch { /* Report one actionable error below. */ }
  if (!url || url.protocol !== 'https:' || isLocalHost(url.hostname) || url.username || url.password || url.search || url.hash) {
    console.error('Set EXPO_PUBLIC_API_URL to the deployed HTTPS API in the EAS preview/production environment before building. Localhost and LAN URLs will not work on another device.');
    process.exitCode = 1;
  } else {
    console.log(`Preview API configured: ${url.origin}${url.pathname.replace(/\/$/, '')}`);
  }
}
