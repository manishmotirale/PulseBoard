import axios from 'axios';
import toast from 'react-hot-toast';
import { clientEnv } from '../config/env';
import { clearAuthStorage, getStoredToken, notifyUnauthorized } from '../utils/storage';
import { extractApiErrorMessage } from '../utils/formatters';

export const apiClient = axios.create({
  baseURL: clientEnv.apiBaseUrl,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isAuthCredentialAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthCredentialAttempt) {
      clearAuthStorage();
      notifyUnauthorized();
      return Promise.reject(error);
    }

    if ((!status || status >= 500) && !error?.config?.suppressErrorToast) {
      toast.error(extractApiErrorMessage(error, 'Server error occurred'));
    }

    return Promise.reject(error);
  }
);
