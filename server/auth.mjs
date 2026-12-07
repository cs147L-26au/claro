import { verifyCredentials } from '@supabase/server/core';
import { ApiError } from './api-error.mjs';

/** Verify a signed-in Supabase user; no admin key or account data is needed. */
export function createAuthenticator({
  url = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL,
  jwks,
} = {}) {
  return async req => {
    const token = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization || '')?.[1];
    if (!token) throw new ApiError(401, 'Sign in to use Claro.');
    if (!url) throw new ApiError(503, 'Sign-in verification is not configured on the server.');
    const { data, error } = await verifyCredentials({ token, apikey: null }, {
      auth: 'user', audience: 'authenticated', issuer: `${url.replace(/\/$/, '')}/auth/v1`,
      env: { url, ...(jwks ? { jwks } : {}) },
    });
    if (error) throw new ApiError(error.status >= 500 ? 503 : 401,
      error.status >= 500 ? 'Sign-in verification is temporarily unavailable. Please try again.' : 'Your session expired. Please sign in again.');
    if (!data.userClaims?.id || data.userClaims.role !== 'authenticated') throw new ApiError(401, 'Sign in to use Claro.');
    return data.userClaims.id;
  };
}
