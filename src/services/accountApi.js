import { auth } from '../config/firebase';

/** Calls /api/account (server checks that need more than the signed-in user's own data). */
export async function callAccountApi(action, payload = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in first.');
  const response = await fetch('/api/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify({ action, ...payload }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed. Please try again.'), { status: response.status });
  return data;
}
