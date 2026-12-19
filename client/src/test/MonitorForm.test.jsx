import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MonitorForm } from '../components/monitors/MonitorForm';

describe('MonitorForm', () => {
  it('validates required fields and URL protocol before submitting', async () => {
    const user = userEvent.setup();
    const onSubmitForm = vi.fn();

    render(<MonitorForm onSubmitForm={onSubmitForm} />);

    await user.type(screen.getByLabelText(/monitor name/i), 'A');
    await user.type(screen.getByLabelText(/target url/i), 'ftp://invalid.host');
    await user.click(screen.getByRole('button', { name: /create monitor/i }));

    expect(await screen.findByText(/at least 2 characters/i)).toBeInTheDocument();
    expect(
      screen.getByText(/only http:\/\/ and https:\/\/ urls are supported/i)
    ).toBeInTheDocument();
    expect(onSubmitForm).not.toHaveBeenCalled();
  });

  it('parses tags, converts numeric fields, and submits a clean payload', async () => {
    const user = userEvent.setup();
    const onSubmitForm = vi.fn().mockResolvedValue(undefined);

    render(<MonitorForm onSubmitForm={onSubmitForm} />);

    await user.type(screen.getByLabelText(/monitor name/i), 'Billing API');
    await user.type(screen.getByLabelText(/target url/i), 'https://billing.example.com/health');
    await user.selectOptions(screen.getByLabelText(/http method/i), 'HEAD');
    await user.selectOptions(screen.getByLabelText(/check interval/i), '1');
    await user.type(screen.getByLabelText(/tags/i), 'Prod, payments, prod');
    await user.click(screen.getByRole('button', { name: /create monitor/i }));

    await waitFor(() => {
      expect(onSubmitForm).toHaveBeenCalledWith({
        name: 'Billing API',
        url: 'https://billing.example.com/health',
        method: 'HEAD',
        intervalMinutes: 1,
        expectedStatus: 200,
        timeoutMs: 10000,
        tags: ['prod', 'payments'],
      });
    });
  });

  it('maps backend 422 field errors onto matching form inputs', async () => {
    const user = userEvent.setup();
    const onSubmitForm = vi.fn().mockRejectedValue({
      response: {
        data: {
          error: {
            message: 'Blocked by SSRF guard',
            details: [{ field: 'url', message: 'Private IP targets are disabled' }],
          },
        },
      },
    });

    render(<MonitorForm onSubmitForm={onSubmitForm} />);

    await user.type(screen.getByLabelText(/monitor name/i), 'Internal API');
    await user.type(screen.getByLabelText(/target url/i), 'http://10.0.0.5/health');
    await user.click(screen.getByRole('button', { name: /create monitor/i }));

    expect(await screen.findByText('Private IP targets are disabled')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Blocked by SSRF guard');
  });
});
