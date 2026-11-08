import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CalendarClock,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  NotebookPen,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router';
import { Logo } from '@/components/Logo';
import { Badge, Button, cx, EmptyState, ErrorState, Loading, Modal, Select } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuth } from './auth';
import { useCurrentLocation, useRealtimeSync, type Role } from './location';

type NavItem = { to: string; label: string; icon: ComponentType<{ className?: string }>; roles?: Role[] };

export const navItems = (): NavItem[] => [
  { to: '/prehlad', label: t().nav.overview, icon: LayoutDashboard, roles: ['owner', 'manager'] },
  { to: '/ulohy', label: t().nav.myTasks, icon: ClipboardList },
  { to: '/checklisty', label: t().nav.checklists, icon: ListChecks },
  { to: '/zmeny', label: t().nav.shifts, icon: CalendarClock },
  { to: '/odovzdavka', label: t().nav.handover, icon: ArrowLeftRight },
  { to: '/zamestnanci', label: t().nav.staff, icon: Users, roles: ['owner', 'manager'] },
  { to: '/zaskolenie', label: t().nav.training, icon: GraduationCap },
  { to: '/hlasenia', label: t().nav.issues, icon: AlertTriangle },
  { to: '/zaznamy', label: t().nav.logs, icon: NotebookPen },
  { to: '/nastavenie-ai', label: t().nav.setup, icon: Sparkles, roles: ['owner'] },
  { to: '/nastavenia', label: t().nav.settings, icon: Settings },
];

const mobilePrimary: Record<Role, string[]> = {
  owner: ['/prehlad', '/ulohy', '/odovzdavka', '/hlasenia'],
  manager: ['/prehlad', '/ulohy', '/odovzdavka', '/hlasenia'],
  employee: ['/ulohy', '/checklisty', '/odovzdavka', '/hlasenia'],
};

/** Generates today's recurring task instances (idempotent) and re-checks due notifications. */
function useEnsureToday(locationId: string) {
  const qc = useQueryClient();
  useQuery({
    queryKey: ['ensure-today', locationId],
    enabled: !!locationId,
    refetchInterval: 10 * 60_000,
    queryFn: async () => {
      const n = unwrap(await supabase.rpc('ensure_today', { p_location: locationId }));
      if (n > 0) await qc.invalidateQueries({ queryKey: ['tasks'] });
      return n;
    },
  });
}

function NotificationsButton() {
  const { session } = useAuth();
  const { locationId } = useCurrentLocation();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['notifications', session?.user.id],
    queryFn: async () =>
      unwrap(
        await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
      ),
  });
  const markRead = useMutation({
    mutationFn: async (ids: string[] | null) => unwrap(await supabase.rpc('mark_notifications_read', { p_ids: ids ?? undefined })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const list = q.data ?? [];
  const unread = list.filter((n) => !n.read_at).length;

  return (
    <>
      <button
        className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        onClick={() => setOpen(true)}
        aria-label={t().notifications.title}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t().notifications.title}
        footer={
          unread > 0 ? (
            <Button variant="secondary" size="sm" loading={markRead.isPending} onClick={() => markRead.mutate(null)}>
              {t().notifications.markAllRead}
            </Button>
          ) : undefined
        }
      >
        {q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState>{t().notifications.empty}</EmptyState>
        ) : (
          <ul className="-mx-2 divide-y divide-slate-100">
            {list.map((n) => (
              <li key={n.id}>
                <button
                  className={cx('w-full rounded-lg px-2 py-3 text-left hover:bg-slate-50', !n.read_at && 'bg-brand-50/60')}
                  onClick={() => {
                    if (!n.read_at) markRead.mutate([n.id]);
                    setOpen(false);
                    if (n.location_id !== locationId) return;
                    if (n.link) nav(n.link);
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900">{n.title}</span>
                    <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(n.created_at)}</span>
                  </div>
                  {n.body && <div className="mt-0.5 line-clamp-2 text-sm text-slate-600">{n.body}</div>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}

function LocationSwitcher() {
  const { memberships, locationId, setLocationId } = useCurrentLocation();
  const nav = useNavigate();
  if (memberships.length <= 1) {
    return <div className="truncate text-sm font-semibold text-slate-900">{memberships[0]?.locations.name}</div>;
  }
  return (
    <Select
      aria-label={t().location.switch}
      className="h-9 max-w-56 font-medium"
      value={locationId}
      onChange={(e) => {
        setLocationId(e.target.value);
        nav('/');
      }}
    >
      {memberships.map((m) => (
        <option key={m.location_id} value={m.location_id}>
          {m.locations.name} · {t().roles[m.role]}
        </option>
      ))}
    </Select>
  );
}

export function AppShell() {
  const ctx = useCurrentLocation();
  const { role, locationId } = ctx;
  const [moreOpen, setMoreOpen] = useState(false);
  const loc = useLocation();
  useRealtimeSync();
  useEnsureToday(locationId);

  if (ctx.loading) return <Loading />;
  if (ctx.error) return <ErrorState error={ctx.error} onRetry={ctx.refetch} />;
  if (!ctx.current) return <Navigate to="/nova-prevadzka" replace />;

  const items = navItems().filter((i) => !i.roles || i.roles.includes(role));
  const primary = items.filter((i) => mobilePrimary[role].includes(i.to));

  return (
    <div className="flex min-h-full">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex items-center gap-2 px-5 py-4">
          <Logo className="size-8" />
          <span className="text-lg font-bold tracking-tight">{t().app.name}</span>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                  isActive ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                )
              }
            >
              <i.icon className="size-4.5" />
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-100 p-3">
          <Button variant="ghost" className="w-full justify-start" icon={<LogOut className="size-4" />} onClick={() => supabase.auth.signOut()}>
            {t().auth.logout}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur">
          <Logo className="size-7 lg:hidden" />
          <div className="min-w-0 flex-1">
            <LocationSwitcher />
          </div>
          <Badge tone="brand" className="hidden sm:inline-flex">
            {t().roles[role]}
          </Badge>
          <NotificationsButton />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white pb-safe lg:hidden">
        {primary.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            className={({ isActive }) =>
              cx('flex flex-col items-center gap-0.5 pt-2 text-[11px] font-medium', isActive ? 'text-brand-700' : 'text-slate-500')
            }
          >
            <i.icon className="size-5" />
            <span className="truncate">{i.label}</span>
          </NavLink>
        ))}
        <button
          className={cx(
            'flex flex-col items-center gap-0.5 pt-2 text-[11px] font-medium',
            !primary.some((p) => loc.pathname.startsWith(p.to)) ? 'text-brand-700' : 'text-slate-500',
          )}
          onClick={() => setMoreOpen(true)}
        >
          <Menu className="size-5" />
          {t().nav.more}
        </button>
      </nav>
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title={t().nav.more}>
        <div className="grid grid-cols-2 gap-2">
          {items
            .filter((i) => !primary.includes(i))
            .map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-2 rounded-lg p-3 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                <i.icon className="size-5 text-brand-700" />
                {i.label}
              </NavLink>
            ))}
          <button
            className="flex items-center gap-2 rounded-lg p-3 text-sm font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            onClick={() => supabase.auth.signOut()}
          >
            <LogOut className="size-5 text-slate-500" />
            {t().auth.logout}
          </button>
        </div>
      </Modal>
    </div>
  );
}

export function HomeRedirect() {
  const { isManager, current, loading } = useCurrentLocation();
  if (loading) return <Loading />;
  if (!current) return <Navigate to="/nova-prevadzka" replace />;
  return <Navigate to={isManager ? '/prehlad' : '/ulohy'} replace />;
}

/** Route guard for manager-only pages (UI only – the server enforces permissions anyway). */
export function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { role } = useCurrentLocation();
  if (!roles.includes(role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}
