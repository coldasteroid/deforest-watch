import { useQuery } from '@tanstack/react-query';
import { client } from '../api/client';

/**
 * Detail for one region, including its alert counts.
 *
 * The delete confirmation has to name what the cascade removes (spec §4.4),
 * and the list response does not carry those counts.
 */
export const useAoi = (id?: string) =>
  useQuery({
    queryKey: ['aoi', id],
    queryFn: () => client.aoi(id!),
    enabled: Boolean(id),
  });
