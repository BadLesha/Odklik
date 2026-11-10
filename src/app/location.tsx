import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { unwrap } from '@/lib/errors';
import { supabase, type Enums, type Tables } from '@/lib/supabase';
import { t } from '@/i18n';
import { useAuth } from './auth';

export type Role = Enums<'member_role'>;
export type MyMembership = Tables<'memberships'> & { locations: Tables<'locations'> };
export type Member = Tables<'memberships'> & {
  profiles: { full_name: string } | null;
  positions: { name: string } | null;
};

type LocationCtx = {
  memberships: MyMembership[];
  current: MyMembership | null;
  location: Tables<'locations'> | null;
  locationId: string;
  role: Role;
  isManager: boolean;
  isOwner: boolean;
  setLocationId: (id: string) => void;
  loading: boolean;
  error: unknown;
  refetch: () => void;
};

const Ctx = createContext<LocationCtx | null>(null);
const STORAGE_KEY = 'odklik.location';

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [selected, setSelected] = useState<string | null>(readStored);

  const q = useQuery({
    queryKey: ['my-memberships', userId],
    enabled: !!userId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('memberships')
          .select('*, locations(*)')
          .eq('user_id', userId!)
          .eq('active', true)
          .order('created_at'),
      ) as unknown as MyMembership[],
  });

  const memberships = useMemo(() => q.data ?? [], [q.data]);
  const current = memberships.find((m) => m.location_id === selected) ?? memberships[0] ?? null;

  const value: LocationCtx = {
    memberships,
    current,
    location: current?.locations ?? null,
    locationId: current?.location_id ?? '',
    role: current?.role ?? 'employee',
    isManager: current?.role === 'owner' || current?.role === 'manager',
    isOwner: current?.role === 'owner',
    setLocationId: (id) => {
      setSelected(id);
      try {
        localStorage.setItem(STORAGE_KEY, id);
      } catch {
        /* ignore */
      }
    },
    loading: q.isLoading,
    error: q.error,
    refetch: () => void q.refetch(),
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocation_() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('LocationProvider missing');
  return ctx;
}
export { useLocation_ as useCurrentLocation };

/** All members of the current location with names – used for assignment pickers and name lookups. */
export function useMembers() {
  const { locationId } = useLocation_();
  const q = useQuery({
    queryKey: ['members', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('memberships')
          .select('*, profiles!memberships_user_id_fkey(full_name), positions(name)')
          .eq('location_id', locationId)
          .order('created_at'),
      ) as unknown as Member[],
  });
  const members = useMemo(() => q.data ?? [], [q.data]);
  const nameOf = useMemo(() => {
    const map = new Map(members.map((m) => [m.user_id, m.profiles?.full_name || '—']));
    return (id: string | null | undefined) => (id ? (map.get(id) ?? t().common.unknownUser) : t().common.none);
  }, [members]);
  return { ...q, members, active: members.filter((m) => m.active), nameOf };
}

export function usePositions() {
  const { locationId } = useLocation_();
  return useQuery({
    queryKey: ['positions', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(await supabase.from('positions').select('*').eq('location_id', locationId).order('name')),
  });
}

/**
 * Realtime: subscribe to changes in the current location and invalidate affected queries,
 * so every device sees updates without reload. RLS is enforced on the realtime stream as well.
 */
const REALTIME_TABLES: Record<string, string[]> = {
  tasks: ['tasks', 'dashboard'],
  issues: ['issues', 'dashboard'],
  handovers: ['handovers', 'dashboard'],
  shifts: ['shifts', 'dashboard'],
  shift_offers: ['shift-offers'],
  memberships: ['members', 'my-memberships'],
  log_entries: ['log-entries', 'dashboard'],
};

export function useRealtimeSync() {
  const { locationId } = useLocation_();
  const { session } = useAuth();
  const qc = useQueryClient();
  const userId = session?.user.id;

  useEffect(() => {
    if (!locationId || !userId) return;
    const channel = supabase.channel(`loc-${locationId}`);
    for (const [table, keys] of Object.entries(REALTIME_TABLES)) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `location_id=eq.${locationId}` },
        () => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] })),
      );
    }
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      () => qc.invalidateQueries({ queryKey: ['notifications'] }),
    );
    channel.subscribe((status) => {
      // after reconnect, refetch everything that may have changed while offline
      if (status === 'SUBSCRIBED') qc.invalidateQueries();
    });
    const onFocus = () => qc.invalidateQueries({ queryKey: ['tasks'] });
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      void supabase.removeChannel(channel);
    };
  }, [locationId, userId, qc]);
}
