import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

export const mswServer = setupServer(
  http.get('http://localhost:5000/api/health', () =>
    HttpResponse.json({
      success: true,
      data: {
        status: 'ok',
        version: '1.0.0',
        environment: 'test',
        uptimeSeconds: 42,
        db: { state: 'connected', isConnected: true, mode: 'embedded' },
      },
    })
  )
);
