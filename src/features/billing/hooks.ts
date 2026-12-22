import { useCallback, useState } from 'react';

import { supabase } from '@/lib/supabase';
import { useFocusLoad } from '@/lib/useFocusLoad';

import { type BillingConfig, type Entitlement, FREE_CONFIG, hasPremium } from './plans';

export interface GroupBilling {
  config: BillingConfig;
  entitlement: Entitlement | null;
  premium: boolean;
  loading: boolean;
  reload: () => Promise<void>;
}

/**
 * Precios y pase de un grupo. Si no se puede leer (sin conexión, sin Supabase), no bloquea nada:
 * el servidor es quien decide de verdad.
 */
export function useGroupBilling(groupId: string | undefined): GroupBilling {
  const [config, setConfig] = useState<BillingConfig>(FREE_CONFIG);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!supabase || !groupId) return setLoading(false);
    try {
      const [cfg, ent] = await Promise.all([
        supabase.from('billing_config').select('*').maybeSingle(),
        supabase.from('group_entitlements').select('premium_until, source').eq('group_id', groupId).maybeSingle(),
      ]);
      if (cfg.data) setConfig(cfg.data as BillingConfig);
      setEntitlement((ent.data as Entitlement | null) ?? null);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useFocusLoad(reload);

  return {
    config,
    entitlement,
    premium: loading || hasPremium(config, entitlement),
    loading,
    reload,
  };
}
