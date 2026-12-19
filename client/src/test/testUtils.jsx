import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../context/authContextObject';
import { ThemeProvider } from '../context/ThemeContext';

export function renderWithProviders(
  ui,
  {
    route = '/',
    authValue = {
      user: { id: '507f1f77bcf86cd799439011', name: 'Test User', email: 'test@pulseboard.dev' },
      token: 'test-jwt',
      isAuthenticated: true,
      isInitializing: false,
      login: async () => {},
      register: async () => {},
      logout: () => {},
    },
  } = {}
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={authValue}>
          <MemoryRouter
            initialEntries={[route]}
            future={{
              v7_startTransition: true,
              v7_relativeSplatPath: true,
            }}
          >
            {ui}
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
