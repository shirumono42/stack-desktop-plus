import { useQuery } from '@tanstack/react-query';
import { settingsService } from '../services/settingsService';

export const tailscaleAccessKey = ['tailscale-access'] as const;

/**
 * Read-only Tailscale probe: installed? connected? MagicDNS name, HTTPS
 * availability, who owns Serve's port 443, plus ready-made links once the user
 * has opted in. Desktop only — the command is not on the web bridge.
 */
export function useTailscaleAccess(enabled = true) {
  return useQuery({
    queryKey: tailscaleAccessKey,
    queryFn: () => settingsService.getTailscaleAccess(),
    enabled,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    retry: false,
  });
}
