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
