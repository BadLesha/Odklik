import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck, Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useCurrentLocation, useMembers } from '@/app/location';
import { Badge, Button, Card, cx, EmptyState, ErrorState, Input, Loading, PageHeader, SectionTitle, Select } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime, fmtTime, todayIn } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { StatusBadge } from '@/features/tasks/TaskCard';
import { TaskDetailModal } from '@/features/tasks/TaskModals';
import { isAssignedTo, isOverdue, useTasksForDate } from '@/features/tasks/api';

function Kpi({ label, value, tone, icon }: { label: string; value: number; tone: string; icon: ReactNode }) {
  return (
    <Card className="flex items-center gap-3 p-4">
      <div className={cx('flex size-10 items-center justify-center rounded-lg', tone)}>{icon}</div>
      <div>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        <div className="text-xs font-medium text-slate-500">{label}</div>
      </div>
    </Card>
  );
}

function useDashboardSide(locationId: string) {
  return useQuery({
    queryKey: ['dashboard', locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const [shifts, issues, handovers] = await Promise.all([
        supabase.from('shifts').select('*, shift_members(user_id)').eq('location_id', locationId).eq('status', 'active').order('started_at'),
        supabase.from('issues').select('*').eq('location_id', locationId).neq('status', 'resolved').order('created_at', { ascending: false }).limit(10),
        supabase.from('handovers').select('*').eq('location_id', locationId).order('created_at', { ascending: false }).limit(5),
      ]);
      return { shifts: unwrap(shifts), issues: unwrap(issues), handovers: unwrap(handovers) };
    },
  });
}

export function DashboardPage() {
  const { location, locationId } = useCurrentLocation();
  const { active, members, nameOf } = useMembers();
  const today = todayIn(location?.timezone ?? 'Europe/Bratislava');
  const [date, setDate] = useState(today);
  const [employee, setEmployee] = useState('');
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
  const { shifts, issues, handovers } = side.data!;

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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t().dashboard.done} value={done.length} tone="bg-emerald-50 text-emerald-600" icon={<CheckCircle2 className="size-5" />} />
        <Kpi label={t().dashboard.pending} value={pending.length} tone="bg-slate-100 text-slate-600" icon={<Clock className="size-5" />} />
        <Kpi label={t().dashboard.overdue} value={overdue.length} tone="bg-red-50 text-red-600" icon={<AlertTriangle className="size-5" />} />
        <Kpi label={t().dashboard.toApprove} value={awaiting.length} tone="bg-violet-50 text-violet-600" icon={<ShieldCheck className="size-5" />} />
      </div>

      <div className="mt-2 grid gap-x-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionTitle>{t().dashboard.tasksToday}</SectionTitle>
          <Card>
            {tasks.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">{t().dashboard.noData}</div>
            ) : (
              <ul className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto">
                {[...overdue, ...awaiting, ...pending, ...done].map((x) => (
                  <li key={x.id}>
                    <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50" onClick={() => setParams({ task: x.id })}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{x.title}</div>
                        <div className="text-xs text-slate-500">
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
              <div className="p-6 text-center text-sm text-slate-500">{t().handover.empty}</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {handovers.map((h) => (
                  <li key={h.id} className="px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{nameOf(h.from_user_id)}</span>
                      <span className="text-slate-400">→</span>
                      <span>{h.accepted_at ? nameOf(h.accepted_by) : <Badge tone="amber">{t().handover.notAccepted}</Badge>}</span>
                      {h.important && <Badge tone="red">{t().handover.important}</Badge>}
                      <span className="ml-auto text-xs text-slate-400">{fmtDateTime(h.created_at)}</span>
                    </div>
                    {h.message && <p className="mt-1 line-clamp-2 text-slate-600">{h.message}</p>}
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
              <div className="text-sm text-slate-500">{t().dashboard.noActiveShift}</div>
            ) : (
              <ul className="space-y-3">
                {shifts.map((s) => (
                  <li key={s.id} className="text-sm">
                    <div className="font-medium">{s.name || t().shifts.title} · {fmtTime(s.started_at)}</div>
                    <div className="text-slate-500">{t().shifts.responsible}: {nameOf(s.responsible_id)}</div>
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
              <div className="p-4 text-sm text-slate-500">{t().issues.empty}</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {issues.map((i) => (
                  <li key={i.id}>
                    <Link to={`/hlasenia?issue=${i.id}`} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50">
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
              <div className="text-sm text-slate-500">{t().dashboard.noData}</div>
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
      <TaskDetailModal taskId={params.get('task')} onClose={() => setParams({})} onEdit={() => setParams({})} />
    </div>
  );
}
