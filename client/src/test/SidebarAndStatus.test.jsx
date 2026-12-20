import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Sidebar } from '../components/layout/Sidebar';
import { PublicStatusPage } from '../pages/PublicStatusPage';
import { mswServer } from './mswServer';
import { renderWithProviders } from './testUtils';

const SUMMARY_URL = 'http://localhost:5000/api/dashboard/summary';
const PUBLIC_STATUS_URL = 'http://localhost:5000/api/status/507f1f77bcf86cd799439011';

describe('Sidebar, BrandLogo, Dark Mode & PublicStatusPage', () => {
  it('renders brand logo, navigation items, live API health, collapse toggle, and dark mode switch', async () => {
    const user = userEvent.setup();

    mswServer.use(
      http.get(SUMMARY_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            counts: { total: 6, up: 4, down: 1, paused: 1, unknown: 0 },
            incidents: { activeTotal: 1, open: 1, acknowledged: 0 },
            last24h: { uptimePercentage: 96.79, totalChecks: 280, avgResponseTimeMs: 234 },
            monitors: [],
            activeIncidents: [],
          },
        })
      )
    );

    renderWithProviders(<Sidebar />);

    expect(screen.getAllByText('Board').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /^dashboard$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^monitors$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^incidents$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^status page$/i })).toBeInTheDocument();
    expect(await screen.findByText(/api & db operational/i)).toBeInTheDocument();

    // Toggle Dark Mode and verify <html> gets 'dark' class
    const darkToggle = screen.getAllByRole('button', { name: /switch to dark mode/i })[0];
    await user.click(darkToggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Toggle Sidebar Collapse -> Expand
    await user.click(screen.getByRole('button', { name: /collapse sidebar/i }));
    expect(screen.getByRole('button', { name: /expand sidebar/i })).toBeInTheDocument();
  });

  it('renders read-only PublicStatusPage without requiring authentication', async () => {
    mswServer.use(
      http.get(PUBLIC_STATUS_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            workspace: { id: '507f1f77bcf86cd799439011', name: 'Frigga Cloud Engineering' },
            overallStatus: 'operational',
            generatedAt: new Date().toISOString(),
            counts: { total: 2, up: 2, down: 0, paused: 0 },
            last24h: { uptimePercentage: 99.95, avgResponseTimeMs: 84, totalChecks: 144 },
            services: [
              {
                id: 'm1',
                name: 'Core Billing API',
                host: 'api.pulseboard.dev',
                status: 'up',
                intervalMinutes: 1,
                lastCheckedAt: new Date().toISOString(),
                lastResponseTimeMs: 78,
                uptime24h: 100,
                tags: ['production'],
              },
            ],
            activeIncidents: [],
            recentIncidents: [],
          },
        })
      )
    );

    renderWithProviders(
      <Routes>
        <Route path="/status/:userId" element={<PublicStatusPage />} />
      </Routes>,
      {
        route: '/status/507f1f77bcf86cd799439011',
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

    expect(await screen.findByText('All Systems Operational')).toBeInTheDocument();
    expect(screen.getByText('Frigga Cloud Engineering')).toBeInTheDocument();
    expect(screen.getByText('Core Billing API')).toBeInTheDocument();
    expect(screen.getByText('99.95%')).toBeInTheDocument();
  });
});
