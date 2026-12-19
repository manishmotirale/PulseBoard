import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import * as incidentsApi from '../api/incidentsApi';
import { extractApiErrorMessage } from '../utils/formatters';
import { LIVE_POLL_INTERVAL_MS } from './useMonitors';

export function useIncidentsList(params) {
  return useQuery({
    queryKey: ['incidents', 'list', params],
    queryFn: () => incidentsApi.listIncidents(params),
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });
}

export function useIncidentDetail(incidentId) {
  return useQuery({
    queryKey: ['incidents', 'detail', incidentId],
    queryFn: () => incidentsApi.getIncident(incidentId),
    enabled: Boolean(incidentId),
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });
}

export function useIncidentActions() {
  const queryClient = useQueryClient();

  const invalidateIncidents = () => {
    queryClient.invalidateQueries({ queryKey: ['incidents'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const acknowledgeMutation = useMutation({
    mutationFn: incidentsApi.acknowledgeIncident,
    onSuccess: () => {
      toast.success('Incident acknowledged');
      invalidateIncidents();
    },
    onError: (err) => toast.error(extractApiErrorMessage(err, 'Failed to acknowledge incident')),
  });

  const resolveMutation = useMutation({
    mutationFn: incidentsApi.resolveIncident,
    onSuccess: () => {
      toast.success('Incident marked as resolved');
      invalidateIncidents();
    },
    onError: (err) => toast.error(extractApiErrorMessage(err, 'Failed to resolve incident')),
  });

  const addNoteMutation = useMutation({
    mutationFn: ({ id, text }) => incidentsApi.addIncidentNote(id, { text }),
    onSuccess: () => {
      toast.success('Note added to incident timeline');
      invalidateIncidents();
    },
    onError: (err) => toast.error(extractApiErrorMessage(err, 'Failed to add note')),
  });

  return {
    acknowledgeMutation,
    resolveMutation,
    addNoteMutation,
  };
}
