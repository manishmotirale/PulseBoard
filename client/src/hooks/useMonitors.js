import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import * as monitorsApi from '../api/monitorsApi';
import * as dashboardApi from '../api/dashboardApi';
import { extractApiErrorMessage } from '../utils/formatters';

export const LIVE_POLL_INTERVAL_MS = 30000;

export function useDashboardSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: dashboardApi.fetchDashboardSummary,
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });
}

export function useMonitorsList(params) {
  return useQuery({
    queryKey: ['monitors', 'list', params],
    queryFn: () => monitorsApi.listMonitors(params),
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });
}

export function useMonitorDetail(monitorId) {
  return useQuery({
    queryKey: ['monitors', 'detail', monitorId],
    queryFn: () => monitorsApi.getMonitor(monitorId),
    enabled: Boolean(monitorId),
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });
}

export function useMonitorChecks(monitorId, params) {
  return useQuery({
    queryKey: ['monitors', 'checks', monitorId, params],
    queryFn: () => monitorsApi.listMonitorChecks(monitorId, params),
    enabled: Boolean(monitorId),
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });
}

export function useMonitorStats(monitorId, range) {
  return useQuery({
    queryKey: ['monitors', 'stats', monitorId, range],
    queryFn: () => monitorsApi.getMonitorStats(monitorId, range),
    enabled: Boolean(monitorId),
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });
}

export function useMonitorActions() {
  const queryClient = useQueryClient();

  const invalidateAllMonitorData = () => {
    queryClient.invalidateQueries({ queryKey: ['monitors'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['incidents'] });
  };

  const pauseMutation = useMutation({
    mutationFn: monitorsApi.pauseMonitor,
    onSuccess: (monitor) => {
      toast.success(`Paused "${monitor.name}"`);
      invalidateAllMonitorData();
    },
    onError: (err) => toast.error(extractApiErrorMessage(err, 'Could not pause monitor')),
  });

  const resumeMutation = useMutation({
    mutationFn: monitorsApi.resumeMonitor,
    onSuccess: (monitor) => {
      toast.success(`Resumed "${monitor.name}"`);
      invalidateAllMonitorData();
    },
    onError: (err) => toast.error(extractApiErrorMessage(err, 'Could not resume monitor')),
  });

  const checkNowMutation = useMutation({
    mutationFn: monitorsApi.triggerManualCheck,
    onSuccess: ({ check }) => {
      if (check.status === 'up') {
        toast.success(`Check passed (${check.responseTimeMs} ms)`);
      } else {
        toast.error(`Check failed: ${check.error || 'Service down'}`);
      }
      invalidateAllMonitorData();
    },
    onError: (err) => toast.error(extractApiErrorMessage(err, 'Manual check failed')),
  });

  const deleteMutation = useMutation({
    mutationFn: monitorsApi.deleteMonitor,
    onSuccess: () => {
      toast.success('Monitor deleted');
      invalidateAllMonitorData();
    },
    onError: (err) => toast.error(extractApiErrorMessage(err, 'Could not delete monitor')),
  });

  return {
    pauseMutation,
    resumeMutation,
    checkNowMutation,
    deleteMutation,
  };
}
