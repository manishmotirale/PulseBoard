import { apiClient } from './client';

export async function fetchPublicStatusPage(userId) {
  const { data } = await apiClient.get(`/status/${userId}`);
  return data.data;
}

export async function fetchApiHealth() {
  const { data } = await apiClient.get('/health', {
    suppressErrorToast: true,
  });
  return data.data;
}
