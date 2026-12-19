import { http, HttpResponse, delay } from 'msw';
import { screen } from '@testing-library/react';
import { DashboardPage } from '../pages/DashboardPage';
import { mswServer } from './mswServer';
import { renderWithProviders } from './testUtils';

const SUMMARY_URL = 'http://localhost:5000/api/dashboard/summary';

describe('DashboardPage (MSW)', () => {
  it('renders loading state while fetching summary', async () => {
    mswServer.use(
      http.get(SUMMARY_URL, async () => {
        await delay(200);
        return HttpResponse.json({
          success: true,
          data: {
            counts: { total: 0, up: 0, down: 0, paused: 0, unknown: 0 },
            incidents: { activeTotal: 0, open: 0, acknowledged: 0 },
            last24h: { uptimePercentage: null, totalChecks: 0, avgResponseTimeMs: null },
            monitors: [],
            activeIncidents: [],
          },
        });
      })
    );

    renderWithProviders(<DashboardPage />);
    expect(screen.getByText(/loading dashboard overview/i)).toBeInTheDocument();
  });

  it('renders empty state when user has no monitors', async () => {
    mswServer.use(
      http.get(SUMMARY_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            counts: { total: 0, up: 0, down: 0, paused: 0, unknown: 0 },
            incidents: { activeTotal: 0, open: 0, acknowledged: 0 },
            last24h: { uptimePercentage: null, totalChecks: 0, avgResponseTimeMs: null },
            monitors: [],
            activeIncidents: [],
          },
        })
      )
    );

    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText(/no monitors configured yet/i)).toBeInTheDocument();
  });

  it('renders error state when the API returns 500', async () => {
    mswServer.use(
      http.get(SUMMARY_URL, () =>
        HttpResponse.json(
          { success: false, error: { code: 'INTERNAL_ERROR', message: 'Database unavailable' } },
          { status: 500 }
        )
      )
    );

    renderWithProviders(<DashboardPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
  });

  it('renders summary cards, active incidents, and monitor rows on success', async () => {
    mswServer.use(
      http.get(SUMMARY_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            counts: { total: 2, up: 1, down: 1, paused: 0, unknown: 0 },
            incidents: { activeTotal: 1, open: 1, acknowledged: 0 },
            last24h: { uptimePercentage: 95.5, totalChecks: 40, avgResponseTimeMs: 120 },
            monitors: [
              {
                id: 'm1',
                name: 'Core API',
                url: 'https://api.example.com/health',
                method: 'GET',
                intervalMinutes: 5,
                status: 'up',
                lastResponseTimeMs: 82,
                uptime24h: 100,
                lastCheckedAt: new Date().toISOString(),
              },
            ],
            activeIncidents: [
              {
                id: 'inc1',
                status: 'open',
                triggerReason: 'Wrong status code: expected 200, received 503',
                startedAt: new Date().toISOString(),
                monitor: { id: 'm2', name: 'Webhook Worker' },
              },
            ],
          },
        })
      )
    );

    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('Core API')).toBeInTheDocument();
    expect(screen.getByText('95.50%')).toBeInTheDocument();
    expect(screen.getByText('Webhook Worker')).toBeInTheDocument();
    expect(screen.getByText(/wrong status code/i)).toBeInTheDocument();
  });
});
