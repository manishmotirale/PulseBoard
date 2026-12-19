import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../context/authContextObject';

export function renderWithProviders(
  ui,
  {
    route = '/',
    authValue = {
      user: { id: 'u1', name: 'Test User', email: 'test@pulseboard.dev' },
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
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}
