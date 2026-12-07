import axios from 'axios';
import { useAuthStore } from '@/store/auth.store';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/**
 * A 401 from these endpoints is an answer the form has to display ("wrong
 * password"), not an expired session. Redirecting on them reloaded the page and
 * destroyed the error message, so a failed sign-in looked like the page simply
 * blinking back to a blank form.
 */
const AUTH_PATHS = ['/auth/login', '/auth/forgot-password', '/auth/reset-password', '/auth/register'];

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error.response?.status;
    const url: string = error.config?.url ?? '';
    const isAuthCall = AUTH_PATHS.some((path) => url.includes(path));

    if (status === 401 && !isAuthCall) {
      // Clear the persisted store as well as the raw token. Removing only
      // `token` left ProtectedRoute seeing a stale session and bouncing the
      // user between /admin and /admin/login.
      useAuthStore.getState().logout();
      if (window.location.pathname !== '/admin/login') {
        window.location.href = '/admin/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;

