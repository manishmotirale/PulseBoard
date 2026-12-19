import { Route, Routes } from 'react-router-dom';
import { screen } from '@testing-library/react';
import { ProtectedRoute } from '../routes/ProtectedRoute';
import { renderWithProviders } from './testUtils';

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to /login', () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/secret" element={<div>Private Dashboard</div>} />
        </Route>
      </Routes>,
      {
        route: '/secret',
        authValue: {
          user: null,
          token: null,
          isAuthenticated: false,
          isInitializing: false,
          login: async () => {},
          register: async () => {},
          logout: () => {},
        },
      }
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Private Dashboard')).not.toBeInTheDocument();
  });

  it('renders protected outlet when authenticated', () => {
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<div>Login Screen</div>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/secret" element={<div>Private Dashboard</div>} />
        </Route>
      </Routes>,
      { route: '/secret' }
    );

    expect(screen.getByText('Private Dashboard')).toBeInTheDocument();
  });
});
