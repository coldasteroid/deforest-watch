import { useMutation, useQueryClient } from '@tanstack/react-query';
import { client } from '../api/client';
import type { AlertOut, AlertStatus } from '../api/types';
import { useApiKeyGate } from '../components/shared/ApiKeyGate';
import { useToasts } from '../components/shared/Toasts';

export type AlertVerdict = 'verified' | 'false_positive' | 'resolved';

const verdictLabel: Record<AlertVerdict, string> = {
  verified: 'verified',
  false_positive: 'marked a false positive',
  resolved: 'resolved',
};

/**
 * Review actions for an alert: verify, mark false positive, resolve.
 *
 * `client.feedback` and `client.resolve` already existed but nothing in the UI
 * called them — the drawer's three buttons had no handlers and its note
 * textarea was unbound, so a reviewer's verdict was never recorded anywhere.
 * `resolved` is a distinct endpoint from the two feedback verdicts, which is
 * why this hook dispatches rather than passing the verdict straight through.
 */
export function useAlertActions(onSettled?: (alert: AlertOut) => void) {
  const queryClient = useQueryClient();
  const { requireKey } = useApiKeyGate();
  const { push } = useToasts();

  const mutation = useMutation({
    mutationFn: ({ id, verdict, note }: { id: string; verdict: AlertVerdict; note?: string }) =>
      verdict === 'resolved'
        ? client.resolve(id, note ? { note } : {})
        : client.feedback(id, verdict, note || undefined),
    onSuccess: (alert, variables) => {
      push({ message: `Alert ${verdictLabel[variables.verdict]}.`, tone: 'success', ttl: 5000 });
      // Every alert view is affected: the table, the row count, the map
      // polygons and the status-breakdown chart all read the same records.
      void queryClient.invalidateQueries({ queryKey: ['alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['alerts.geojson'] });
      void queryClient.invalidateQueries({ queryKey: ['alert', variables.id] });
      void queryClient.invalidateQueries({ queryKey: ['metrics'] });
      onSettled?.(alert);
    },
    onError: (error: { detail?: string }) => {
      push({
        message: error?.detail ?? 'The review could not be saved.',
        tone: 'error',
        ttl: 0,
      });
    },
  });

  /** Submit a verdict, prompting for the API key first when none is stored. */
  const submit = (id: string, verdict: AlertVerdict, note?: string) =>
    requireKey(() => mutation.mutate({ id, verdict, note }));

  return {
    submit,
    isPending: mutation.isPending,
    pendingVerdict: mutation.isPending ? mutation.variables?.verdict : undefined,
  };
}

/** The verdicts worth offering for an alert in a given status. */
export const availableVerdicts = (status: AlertStatus): AlertVerdict[] => {
  if (status === 'resolved') return [];
  if (status === 'false_positive') return ['verified', 'resolved'];
  if (status === 'verified') return ['false_positive', 'resolved'];
  return ['verified', 'false_positive', 'resolved'];
};
