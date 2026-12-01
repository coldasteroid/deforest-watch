import { useQuery } from '@tanstack/react-query';
import { client } from '../api/client';

/** The newest Earth Engine composite, for one region when `aoiId` is given.
 *
 * Without a region the API returns whichever composite was fetched last, so
 * the imagery layers only ever matched one region and every other one showed
 * "No cached composite" with its rasters sitting on disk.
 */
export const useLiveSnapshot = (aoiId?: string) =>
  useQuery({
    queryKey: ['live-snapshot', aoiId ?? null],
    queryFn: () => client.liveSnapshot(aoiId),
    retry: false,
    refetchInterval: 30_000,
  });
