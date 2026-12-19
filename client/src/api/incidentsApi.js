import { apiClient } from './client';

export async function listIncidents(params = {}) {
  const { data } = await apiClient.get('/incidents', { params });
  return {
    incidents: data.data.incidents,
    meta: data.meta,
  };
}

export async function getIncident(id) {
  const { data } = await apiClient.get(`/incidents/${id}`);
  return data.data.incident;
}

export async function acknowledgeIncident(id) {
  const { data } = await apiClient.patch(`/incidents/${id}/acknowledge`);
  return data.data.incident;
}

export async function resolveIncident(id) {
  const { data } = await apiClient.patch(`/incidents/${id}/resolve`);
  return data.data.incident;
}

export async function addIncidentNote(id, payload) {
  const { data } = await apiClient.post(`/incidents/${id}/notes`, payload);
  return data.data.incident;
}
