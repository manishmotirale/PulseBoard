import { Route, Routes } from 'react-router-dom';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginPage } from '../pages/LoginPage';
import { renderWithProviders } from './testUtils';

describe('LoginPage', () => {
  it('shows validation errors for invalid email and empty password', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      {
        route: '/login',
        authValue: {
          user: null,
          token: null,
          isAuthenticated: false,
          isInitializing: false,
          login: vi.fn(),
          register: vi.fn(),
          logout: vi.fn(),
        },
      }
    );

    await user.type(screen.getByLabelText(/email address/i), 'bad-email');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/please enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
  });

  it('calls login with credentials and shows server error message on failure', async () => {
    const user = userEvent.setup();
    const failingLogin = vi.fn().mockRejectedValue({
      response: { data: { error: { message: 'Invalid email or password' } } },
    });

    renderWithProviders(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
      {
        route: '/login',
        authValue: {
          user: null,
          token: null,
          isAuthenticated: false,
          isInitializing: false,
          login: failingLogin,
          register: vi.fn(),
          logout: vi.fn(),
        },
      }
    );

    expect(screen.queryByText(/seeded demo account/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/email address/i), 'user@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(failingLogin).toHaveBeenCalledWith({
        email: 'user@example.com',
        password: 'WrongPass123!',
      });
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});
