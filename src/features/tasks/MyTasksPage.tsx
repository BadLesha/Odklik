import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Plus } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useUserId } from '@/app/auth';
import { useCurrentLocation, useMembers, usePositions } from '@/app/location';
import { Button, Card, cx, EmptyState, ErrorState, Input, Loading, SectionTitle } from '@/components/ui';
import { dateLocale, t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { todayIn } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { NewIssueModal } from '@/features/issues/IssuesPage';
import { TaskCard } from './TaskCard';
import { TaskDetailModal, TaskFormModal } from './TaskModals';
import { isAssignedTo, isOverdue, useTasksForDate, type Task } from './api';

const dayPartOrder = { opening: 0, during: 1, closing: 2, anytime: 3 } as const;

export function useChecklists() {
  const { locationId } = useCurrentLocation();
  return useQuery({
    queryKey: ['checklists', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(await supabase.from('checklists').select('*').eq('location_id', locationId).order('sort')),
  });
}

/** Groups tasks into sections by checklist (ordered by part of day), ad-hoc tasks last. */
export function groupTasks(tasks: Task[], checklists: { id: string; name: string; day_part: keyof typeof dayPartOrder; sort: number }[]) {
  const byId = new Map(checklists.map((c) => [c.id, c]));
  const groups = new Map<string, { key: string; title: string; order: number; tasks: Task[] }>();
  for (const task of tasks) {
    const c = task.checklist_id ? byId.get(task.checklist_id) : undefined;
    const key = c?.id ?? 'other';
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        title: c?.name ?? t().tasks.otherTasks,
        order: c ? dayPartOrder[c.day_part] * 100 + c.sort : 1000,
        tasks: [],
      });
    }
    groups.get(key)!.tasks.push(task);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order);
}

/** Open first: overdue, then in progress / pending, then awaiting approval, done last. */
export function rank(x: Task) {
  if (isOverdue(x)) return 0;
  if (x.status === 'in_progress') return 1;
  if (x.status === 'pending') return 2;
  if (x.status === 'awaiting_approval') return 3;
  return 4;
}

/** Big header from the design: overline, title, "14/19 hotovo" and a red progress bar. */
export function ProgressHeader({ overline, title, done, total, actions }: { overline: string; title: string; done: number; total: number; actions?: ReactNode }) {
  return (
    <div className="mb-5">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">{overline}</div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">{title}</h1>
        </div>
        {total > 0 && (
          <div className="shrink-0 text-right leading-none">
            <span className="text-3xl font-bold tabular-nums text-stone-900">{done}</span>
            <span className="text-base font-semibold text-stone-400">/{total}</span>
            <div className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-stone-400">{t().tasks.doneCount}</div>
          </div>
        )}
      </div>
      {total > 0 && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-200">
          <div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
      )}
      {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      className={cx(
        'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition',
        active ? 'bg-stone-900 text-white' : 'bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-50',
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

type Scope = 'mine' | 'all' | 'approve';

export function MyTasksPage() {
  const { location, current, role, isManager } = useCurrentLocation();
  const userId = useUserId();
  const nav = useNavigate();
  const { nameOf } = useMembers();
  const positions = usePositions().data ?? [];
  const [params, setParams] = useSearchParams();
  const today = todayIn(location?.timezone ?? 'Europe/Bratislava');
  const [date, setDate] = useState(today);
  const [scope, setScope] = useState<Scope>('mine');
  const [position, setPosition] = useState<string>('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [problemTask, setProblemTask] = useState<Task | null>(null);
  const q = useTasksForDate(date);
  const checklists = useChecklists().data ?? [];
  const openTaskId = params.get('task');

  const me = { userId, positionId: current?.position_id ?? null, role };
  const all = useMemo(() => q.data ?? [], [q.data]);
  const inScope = useMemo(() => {
    if (scope === 'approve') return all.filter((x) => x.status === 'awaiting_approval');
    if (scope === 'all') return all;
    return all.filter((x) => isAssignedTo(x, me));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, scope, userId, me.positionId, me.role]);

  // position pills ("Barista (4)") built from the tasks currently in scope
  const positionCounts = positions
    .map((p) => ({ p, n: inScope.filter((x) => x.assign_position_id === p.id && x.status !== 'done').length }))
    .filter((x) => inScope.some((y) => y.assign_position_id === x.p.id));
  const visible = position ? inScope.filter((x) => x.assign_position_id === position) : inScope;

  const done = inScope.filter((x) => x.status === 'done').length;
  const toApprove = all.filter((x) => x.status === 'awaiting_approval').length;
  const groups = groupTasks([...visible].sort((a, b) => rank(a) - rank(b)), checklists);
  const contextOf = (x: Task) =>
    x.assign_position_id ? positions.find((p) => p.id === x.assign_position_id)?.name : x.assign_user_id ? nameOf(x.assign_user_id) : null;
  const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'numeric' });

  return (
    <div className="mx-auto max-w-2xl">
      <ProgressHeader
        overline={date === today ? `${t().common.today} · ${dateLabel}` : dateLabel}
        title={t().tasks.shiftChecklist}
        done={done}
        total={inScope.length}
        actions={
          isManager && (
            <>
              <Input type="date" className="w-40" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />
              <Button icon={<Plus className="size-4" />} onClick={() => { setEditing(null); setFormOpen(true); }}>
                {t().tasks.new}
              </Button>
            </>
          )
        }
      />

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {isManager && (
          <>
            <Pill active={scope === 'mine' && !position} onClick={() => { setScope('mine'); setPosition(''); }}>{t().tasks.mine}</Pill>
            <Pill active={scope === 'all' && !position} onClick={() => { setScope('all'); setPosition(''); }}>{t().common.all}</Pill>
            <Pill active={scope === 'approve'} onClick={() => { setScope('approve'); setPosition(''); }}>
              {t().tasks.toApprove}{toApprove ? ` (${toApprove})` : ''}
            </Pill>
          </>
        )}
        {!isManager && positionCounts.length > 0 && (
          <Pill active={!position} onClick={() => setPosition('')}>{t().common.all}</Pill>
        )}
        {scope !== 'approve' &&
          (isManager || positionCounts.length > 1) &&
          positionCounts.map(({ p, n }) => (
            <Pill key={p.id} active={position === p.id} onClick={() => setPosition(position === p.id ? '' : p.id)}>
              {p.name} ({n})
            </Pill>
          ))}
      </div>

      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState>{scope === 'mine' ? t().tasks.empty : t().tasks.emptyAll}</EmptyState>
      ) : (
        groups.map((g) => (
          <section key={g.key}>
            <SectionTitle>
              {g.title}{' '}
              <span className="font-semibold normal-case text-stone-400">
                {g.tasks.filter((x) => x.status === 'done').length}/{g.tasks.length}
              </span>
            </SectionTitle>
            <div className="space-y-2.5">
              {g.tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  context={contextOf(task)}
                  canWork={isManager || isAssignedTo(task, me)}
                  onOpen={() => setParams({ task: task.id })}
                  onProblem={setProblemTask}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {date === today && (
        <Card className="mt-6 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">{t().handover.title}</div>
            <span className="text-xs font-semibold text-emerald-600">{t().nav.handover}</span>
          </div>
          <div className="mb-3 text-sm text-stone-500">{t().tasks.handoverHint}</div>
          <Button size="lg" className="w-full" icon={<ArrowRightLeft className="size-5" />} onClick={() => nav('/odovzdavka')}>
            {t().tasks.handoverCta}
          </Button>
        </Card>
      )}

      <TaskDetailModal
        taskId={openTaskId}
        onClose={() => setParams({})}
        onEdit={(task) => {
          setParams({});
          setEditing(task);
          setFormOpen(true);
        }}
      />
      <TaskFormModal open={formOpen} onClose={() => setFormOpen(false)} task={editing} date={date} />
      <NewIssueModal
        open={!!problemTask}
        onClose={() => setProblemTask(null)}
        initialTitle={problemTask ? `${t().tasks.problemTitle}: ${problemTask.title}`.slice(0, 200) : ''}
      />
    </div>
  );
}
