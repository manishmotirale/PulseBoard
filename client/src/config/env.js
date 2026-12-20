const defaultApiBaseUrl = import.meta.env?.PROD ? '/api' : 'http://localhost:5000/api';
const rawApiBaseUrl = import.meta.env?.VITE_API_BASE_URL || defaultApiBaseUrl;

export const clientEnv = Object.freeze({
  apiBaseUrl: rawApiBaseUrl.replace(/\/+$/, ''),
});
