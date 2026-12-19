import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as authApi from '../api/authApi';
import {
  clearAuthStorage,
  getStoredToken,
  getStoredUser,
  setStoredToken,
  setStoredUser,
  subscribeUnauthorized,
} from '../utils/storage';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(() => getStoredUser());
  const [isInitializing, setIsInitializing] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearAuthStorage();
    setToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    const unsubscribe = subscribeUnauthorized(() => {
      logout();
    });
    return unsubscribe;
  }, [logout]);

  useEffect(() => {
    let active = true;
    const existingToken = getStoredToken();

    if (!existingToken) {
      setIsInitializing(false);
      return undefined;
    }

    authApi
      .fetchCurrentUser()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        setStoredUser(currentUser);
      })
      .catch(() => {
        if (!active) return;
        logout();
      })
      .finally(() => {
        if (active) {
          setIsInitializing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [logout]);

  const login = useCallback(
    async (credentials) => {
      const result = await authApi.loginUser(credentials);
      setStoredToken(result.token);
      setStoredUser(result.user);
      setToken(result.token);
      setUser(result.user);
      queryClient.clear();
      return result.user;
    },
    [queryClient]
  );

  const register = useCallback(
    async (payload) => {
      const result = await authApi.registerUser(payload);
      setStoredToken(result.token);
      setStoredUser(result.user);
      setToken(result.token);
      setUser(result.user);
      queryClient.clear();
      return result.user;
    },
    [queryClient]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      isInitializing,
      login,
      register,
      logout,
    }),
    [user, token, isInitializing, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
