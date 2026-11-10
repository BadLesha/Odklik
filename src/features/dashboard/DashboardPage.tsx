import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useCurrentLocation, useMembers } from '@/app/location';
import { Badge, Button, Card, cx, EmptyState, ErrorState, Input, Loading, PageHeader, SectionTitle, Select } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime, fmtTime, todayIn } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { StatusBadge } from '@/features/tasks/TaskCard';
import { TaskDetailModal, TaskFormModal } from '@/features/tasks/TaskModals';
import { isAssignedTo, isOverdue, useTasksForDate } from '@/features/tasks/api';

function Kpi({ label, value, tone, icon }: { label: string; value: number; tone: string; icon: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold', tone)}>
      {icon}
      <span className="tabular-nums">{value}</span>
      <span className="font-medium opacity-80">{label}</span>
    </span>
  );
}

function useDashboardSide(locationId: string) {
  return useQuery({
    queryKey: ['dashboard', locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 3600_000).toISOString();
      const [shifts, issues, handovers, events, logs, newIssues] = await Promise.all([
        supabase.from('shifts').select('*, shift_members(user_id)').eq('location_id', locationId).eq('status', 'active').order('started_at'),
        supabase.from('issues').select('*').eq('location_id', locationId).neq('status', 'resolved').order('created_at', { ascending: false }).limit(10),
        supabase.from('handovers').select('*').eq('location_id', locationId).order('created_at', { ascending: false }).limit(5),
        supabase
          .from('task_events')
          .select('id, type, actor_id, created_at, task_id, tasks(title, photo_path)')
          .eq('location_id', locationId)
          .in('type', ['completed', 'approved', 'rejected'])
          .gte('created_at', since)
          .order('created_at', { ascending: false })
          .limit(12),
        supabase
          .from('log_entries')
          .select('id, recorded_by, recorded_at, values, out_of_range, form_id, log_forms(name, fields)')
          .eq('location_id', locationId)
          .gte('recorded_at', since)
          .order('recorded_at', { ascending: false })
          .limit(30),
        supabase.from('issues').select('id, title, reported_by, created_at').eq('location_id', locationId).gte('created_at', since).order('created_at', { ascending: false }).limit(8),
      ]);
      const logRows = unwrap(logs);
      const ev = (e: { type: string }) => (t().tasks.events as Record<string, string>)[e.type] ?? e.type;
      const activity: Activity[] = [
        ...unwrap(events).map((e) => {
          const task = e.tasks as { title: string; photo_path: string | null } | null;
          return {
            id: `e${e.id}`,
            at: e.created_at,
            title: task?.title ?? '—',
            actor: e.actor_id,
            detail: task?.photo_path && e.type === 'completed' ? `${ev(e)} ${t().dashboard.withPhoto}` : ev(e),
            link: `/ulohy?task=${e.task_id}`,
          };
        }),
        ...logRows.slice(0, 10).map((l) => {
          const form = l.log_forms as { name: string; fields: { key: string; unit?: string | null; type: string }[] } | null;
          const vals = (form?.fields ?? [])
            .filter((f) => f.type === 'number')
            .map((f) => `${(l.values as Record<string, unknown>)[f.key] ?? '—'}${f.unit ? ` ${f.unit}` : ''}`)
            .join(' / ');
          return {
            id: `l${l.id}`,
            at: l.recorded_at,
            title: form?.name ?? t().logs.title,
            actor: l.recorded_by,
            detail: `${vals}${l.out_of_range ? ` • ${t().logs.outOfRange}` : ''}`,
            link: `/zaznamy?form=${l.form_id}`,
          };
        }),
        ...unwrap(newIssues).map((i) => ({
          id: `i${i.id}`,
          at: i.created_at,
          title: i.title,
          actor: i.reported_by,
          detail: t().issues.events.created,
          link: `/hlasenia?issue=${i.id}`,
        })),
      ]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 8);
      // hygiene checks of the location's "today"
      const tz = (await supabase.from('locations').select('timezone').eq('id', locationId).single()).data?.timezone ?? 'Europe/Bratislava';
      const todayLogs = logRows.filter((l) => todayIn(tz, new Date(l.recorded_at)) === todayIn(tz));
      return {
        shifts: unwrap(shifts),
        issues: unwrap(issues),
        handovers: unwrap(handovers),
        activity,
        checks: { total: todayLogs.length, outOfRange: todayLogs.filter((l) => l.out_of_range).length },
      };
    },
  });
}

export function DashboardPage() {
  const { location, locationId } = useCurrentLocation();
  const { active, members, nameOf } = useMembers();
  const today = todayIn(location?.timezone ?? 'Europe/Bratislava');
  const [date, setDate] = useState(today);
  const [employee, setEmployee] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const tasksQ = useTasksForDate(date);
  const side = useDashboardSide(locationId);

  if (tasksQ.isLoading || side.isLoading) return <Loading />;
  if (tasksQ.error || side.error) return <ErrorState error={tasksQ.error ?? side.error} onRetry={() => { tasksQ.refetch(); side.refetch(); }} />;

  const allTasks = tasksQ.data ?? [];
  const emp = members.find((m) => m.user_id === employee);
  const tasks = emp
    ? allTasks.filter(
        (x) => x.completed_by === emp.user_id || isAssignedTo(x, { userId: emp.user_id, positionId: emp.position_id, role: emp.role }),
      )
    : allTasks;
  const done = tasks.filter((x) => x.status === 'done');
  const overdue = tasks.filter((x) => isOverdue(x));
  const awaiting = tasks.filter((x) => x.status === 'awaiting_approval');
  const pending = tasks.filter((x) => (x.status === 'pending' || x.status === 'in_progress') && !isOverdue(x));
  const { shifts, issues, handovers, checks } = side.data!;
  const onShift = new Set(shifts.flatMap((s) => [...s.shift_members.map((m) => m.user_id), s.responsible_id].filter(Boolean))).size;

  const perEmployee = active
    .map((m) => ({ m, done: allTasks.filter((x) => x.completed_by === m.user_id).length }))
    .filter((x) => x.done > 0)
    .sort((a, b) => b.done - a.done);

  return (
    <div>
      <PageHeader
        title={t().dashboard.title}
        subtitle={
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 animate-pulse rounded-full bg-emerald-500" /> {t().dashboard.live}
          </span>
        }
        actions={
          <>
            <Input type="date" className="w-40" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
            <Select className="w-48" value={employee} onChange={(e) => setEmployee(e.target.value)} aria-label={t().common.employee}>
              <option value="">{t().common.all}</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.profiles?.full_name || '—'}</option>
              ))}
            </Select>
          </>
        }
      />

      {allTasks.length === 0 && date === today && (
        <div className="mb-5">
          <EmptyState
            icon={<Sparkles className="size-8 text-brand-500" />}
            action={<Link to="/nastavenie-ai"><Button>{t().dashboard.startSetup}</Button></Link>}
          >
            {t().dashboard.setupHint}
          </EmptyState>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-3">
          <StatusHero
            locationName={location?.name ?? ''}
            done={done.length}
            total={tasks.length}
            overdue={overdue.length}
            awaiting={awaiting.length}
            openIssues={issues.length}
          />
          <div className="grid grid-cols-3 gap-2">
            <Stat label={t().dashboard.tasks} value={`${done.length}/${tasks.length}`} sub={tasks.length ? `${Math.round((done.length / tasks.length) * 100)} %` : '—'} />
            <Stat label={t().dashboard.onShift} value={String(onShift)} sub={t().dashboard.active} />
            <Stat
              label={t().dashboard.checks}
              value={checks.total === 0 ? '—' : checks.outOfRange > 0 ? '!' : '✓'}
              sub={checks.total === 0 ? t().dashboard.noChecks : checks.outOfRange > 0 ? t().logs.outOfRange : t().dashboard.inNorm}
              tone={checks.outOfRange > 0 ? 'bad' : checks.total ? 'good' : undefined}
            />
          </div>
          <Button size="lg" className="w-full" icon={<Zap className="size-5" />} onClick={() => setQuickOpen(true)}>
            {t().dashboard.quickTask}
          </Button>
          <ActivityFeed items={side.data!.activity} nameOf={nameOf} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2">
            <Kpi label={t().dashboard.done} value={done.length} tone="bg-emerald-50 text-emerald-700" icon={<CheckCircle2 className="size-4" />} />
            <Kpi label={t().dashboard.pending} value={pending.length} tone="bg-white text-stone-700 ring-1 ring-stone-200" icon={<Clock className="size-4" />} />
            <Kpi label={t().dashboard.overdue} value={overdue.length} tone="bg-brand-50 text-brand-700" icon={<AlertTriangle className="size-4" />} />
            <Kpi label={t().dashboard.toApprove} value={awaiting.length} tone="bg-violet-50 text-violet-700" icon={<ShieldCheck className="size-4" />} />
          </div>

      <div className="mt-2 grid grid-cols-1 gap-x-6 2xl:grid-cols-3">
        <div className="2xl:col-span-2">
          <SectionTitle>{t().dashboard.tasksToday}</SectionTitle>
          <Card>
            {tasks.length === 0 ? (
              <div className="p-6 text-center text-sm text-stone-500">{t().dashboard.noData}</div>
            ) : (
              <ul className="max-h-[520px] divide-y divide-stone-100 overflow-y-auto">
                {[...overdue, ...awaiting, ...pending, ...done].map((x) => (
                  <li key={x.id}>
                    <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-stone-50" onClick={() => setParams({ task: x.id })}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{x.title}</div>
                        <div className="text-xs text-stone-500">
                          {[x.due_at && fmtTime(x.due_at), x.completed_by && `${nameOf(x.completed_by)} ${fmtTime(x.completed_at)}`]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      {x.priority === 'high' && <Badge tone="red">!</Badge>}
                      <StatusBadge task={x} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <SectionTitle actions={<Link className="text-sm text-brand-700" to="/odovzdavka">{t().handover.history} →</Link>}>
            {t().dashboard.lastHandovers}
          </SectionTitle>
          <Card>
            {handovers.length === 0 ? (
              <div className="p-6 text-center text-sm text-stone-500">{t().handover.empty}</div>
            ) : (
              <ul className="divide-y divide-stone-100">
                {handovers.map((h) => (
                  <li key={h.id} className="px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{nameOf(h.from_user_id)}</span>
                      <span className="text-stone-400">→</span>
                      <span>{h.accepted_at ? nameOf(h.accepted_by) : <Badge tone="amber">{t().handover.notAccepted}</Badge>}</span>
                      {h.important && <Badge tone="red">{t().handover.important}</Badge>}
                      <span className="ml-auto text-xs text-stone-400">{fmtDateTime(h.created_at)}</span>
                    </div>
                    {h.message && <p className="mt-1 line-clamp-2 text-stone-600">{h.message}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div>
          <SectionTitle>{t().dashboard.activeShifts}</SectionTitle>
          <Card className="p-4">
            {shifts.length === 0 ? (
              <div className="text-sm text-stone-500">{t().dashboard.noActiveShift}</div>
            ) : (
              <ul className="space-y-3">
                {shifts.map((s) => (
                  <li key={s.id} className="text-sm">
                    <div className="font-medium">{s.name || t().shifts.title} · {fmtTime(s.started_at)}</div>
                    <div className="text-stone-500">{t().shifts.responsible}: {nameOf(s.responsible_id)}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {s.shift_members.map((m) => <Badge key={m.user_id} tone="brand">{nameOf(m.user_id)}</Badge>)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <SectionTitle actions={<Link className="text-sm text-brand-700" to="/hlasenia">→</Link>}>{t().dashboard.openIssues}</SectionTitle>
          <Card>
            {issues.length === 0 ? (
              <div className="p-4 text-sm text-stone-500">{t().issues.empty}</div>
            ) : (
              <ul className="divide-y divide-stone-100">
                {issues.map((i) => (
                  <li key={i.id}>
                    <Link to={`/hlasenia?issue=${i.id}`} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-stone-50">
                      <span className="min-w-0 flex-1 truncate">{i.title}</span>
                      {i.priority === 'high' && <Badge tone="red">{t().priority.high}</Badge>}
                      <Badge tone={i.status === 'open' ? 'amber' : 'blue'}>{t().issues.status[i.status]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <SectionTitle>{t().dashboard.byEmployee}</SectionTitle>
          <Card className="p-4">
            {perEmployee.length === 0 ? (
              <div className="text-sm text-stone-500">{t().dashboard.noData}</div>
            ) : (
              <ul className="space-y-2 text-sm">
                {perEmployee.map(({ m, done }) => (
                  <li key={m.user_id} className="flex items-center justify-between">
                    <button className="hover:underline" onClick={() => setEmployee(m.user_id)}>{m.profiles?.full_name || '—'}</button>
                    <Badge tone="green">{done} ✓</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
        </div>
      </div>
      <TaskDetailModal taskId={params.get('task')} onClose={() => setParams({})} onEdit={() => setParams({})} />
      <TaskFormModal open={quickOpen} onClose={() => setQuickOpen(false)} date={today} />
    </div>
  );
}

// ---------------------------------------------------------------- design blocks

function StatusHero(p: { locationName: string; done: number; total: number; overdue: number; awaiting: number; openIssues: number }) {
  const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
  const ok = p.overdue === 0 && p.openIssues === 0;
  const title = ok ? t().dashboard.allGood : t().dashboard.attention;
  const details = [
    p.locationName,
    p.overdue > 0 && `${p.overdue} ${t().dashboard.overdueShort}`,
    p.openIssues > 0 && `${p.openIssues} ${t().dashboard.issuesShort}`,
    p.awaiting > 0 && `${p.awaiting} ${t().dashboard.toApproveShort}`,
  ].filter(Boolean).join(' • ');
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className={cx('flex size-10 shrink-0 items-center justify-center rounded-full', ok ? 'bg-emerald-50 text-emerald-600' : 'bg-brand-50 text-brand-700')}>
          {ok ? <CheckCircle2 className="size-6" /> : <AlertTriangle className="size-6" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-lg font-bold leading-tight">{title}</div>
          <div className="mt-0.5 text-xs leading-snug text-stone-500">
            {details}
          </div>
        </div>
        <span className={cx('rounded-full px-2 py-0.5 text-xs font-bold', ok ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-700')}>{pct} %</span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-200">
        <div className={cx('h-full rounded-full transition-all', ok ? 'bg-emerald-500' : 'bg-brand-700')} style={{ width: `${pct}%` }} />
      </div>
    </Card>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'good' | 'bad' }) {
  return (
    <Card className="px-2 py-3 text-center">
      <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">{label}</div>
      <div className={cx('mt-1 text-2xl font-bold tabular-nums', tone === 'bad' ? 'text-brand-700' : tone === 'good' ? 'text-emerald-600' : 'text-stone-900')}>
        {value}
      </div>
      <div className="truncate text-[11px] text-stone-500">{sub}</div>
    </Card>
  );
}

export type Activity = { id: string; at: string; title: string; actor: string | null; detail: string; link: string };

const avatarTones = ['bg-brand-700', 'bg-stone-700', 'bg-emerald-600', 'bg-sky-600', 'bg-violet-600', 'bg-amber-600'];

function ActivityFeed({ items, nameOf }: { items: Activity[]; nameOf: (id: string | null) => string }) {
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-bold">{t().dashboard.recentActivity}</div>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-stone-400">
          <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" /> {t().dashboard.realtime}
        </span>
      </div>
      {items.length === 0 ? (
        <div className="py-4 text-center text-sm text-stone-500">{t().dashboard.noData}</div>
      ) : (
        <ul className="space-y-1">
          {items.map((a) => {
            const name = a.actor ? nameOf(a.actor) : '';
            const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '•';
            const tone = avatarTones[[...(a.actor ?? '')].reduce((s, c) => s + c.charCodeAt(0), 0) % avatarTones.length];
            return (
              <li key={a.id}>
                <Link to={a.link} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-stone-50">
                  <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white', tone)}>{initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{a.title}</span>
                    <span className="block truncate text-xs text-stone-500">{[name, a.detail].filter(Boolean).join(' • ')}</span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-stone-400">{fmtTime(a.at)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
