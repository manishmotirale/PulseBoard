import { apiClient } from './client';

export async function listMonitors(params = {}) {
  const { data } = await apiClient.get('/monitors', { params });
  return {
    monitors: data.data.monitors,
    meta: data.meta,
  };
}

export async function getMonitor(id) {
  const { data } = await apiClient.get(`/monitors/${id}`);
  return data.data.monitor;
}

export async function createMonitor(payload) {
  const { data } = await apiClient.post('/monitors', payload);
  return data.data.monitor;
}

export async function updateMonitor(id, payload) {
  const { data } = await apiClient.patch(`/monitors/${id}`, payload);
  return data.data.monitor;
}

export async function deleteMonitor(id) {
  const { data } = await apiClient.delete(`/monitors/${id}`);
  return data.data;
}

export async function pauseMonitor(id) {
  const { data } = await apiClient.post(`/monitors/${id}/pause`);
  return data.data.monitor;
}

export async function resumeMonitor(id) {
  const { data } = await apiClient.post(`/monitors/${id}/resume`);
  return data.data.monitor;
}

export async function triggerManualCheck(id) {
  const { data } = await apiClient.post(`/monitors/${id}/check`);
  return data.data;
}

export async function listMonitorChecks(id, params = {}) {
  const { data } = await apiClient.get(`/monitors/${id}/checks`, { params });
  return {
    checks: data.data.checks,
    meta: data.meta,
  };
}

export async function getMonitorStats(id, range = '24h') {
  const { data } = await apiClient.get(`/monitors/${id}/stats`, {
    params: { range },
  });
  return data.data.stats;
}

export async function exportMonitorChecksCsv(id, params = {}) {
  const response = await apiClient.get(`/monitors/${id}/checks/export`, {
    params,
    responseType: 'blob',
  });

  const disposition = response.headers?.['content-disposition'] || '';
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
  const rangeLabel = params.range || '24h';
  const filename = filenameMatch ? filenameMatch[1] : `monitor-checks-${rangeLabel}.csv`;

  const blob =
    response.data instanceof Blob
      ? response.data
      : new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.URL.revokeObjectURL(objectUrl);

  return { filename };
}
