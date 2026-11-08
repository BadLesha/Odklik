import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useUserId } from '@/app/auth';
import { useCurrentLocation } from '@/app/location';
import { Button, cx, EmptyState, ErrorState, Input, Loading, PageHeader, SectionTitle } from '@/components/ui';
import { fmt, t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { todayIn } from '@/lib/format';
import { supabase } from '@/lib/supabase';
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
        title: c?.name ?? t().nav.myTasks,
        order: c ? dayPartOrder[c.day_part] * 100 + c.sort : 1000,
        tasks: [],
      });
    }
    groups.get(key)!.tasks.push(task);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order);
}

type Tab = 'mine' | 'all' | 'approve';

export function MyTasksPage() {
  const { location, current, role, isManager } = useCurrentLocation();
  const userId = useUserId();
  const [params, setParams] = useSearchParams();
  const today = todayIn(location?.timezone ?? 'Europe/Bratislava');
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState<Tab>('mine');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const q = useTasksForDate(date);
  const checklists = useChecklists().data ?? [];
  const openTaskId = params.get('task');

  const me = { userId, positionId: current?.position_id ?? null, role };
  const all = useMemo(() => q.data ?? [], [q.data]);
  const visible = useMemo(() => {
    if (tab === 'approve') return all.filter((x) => x.status === 'awaiting_approval');
    if (tab === 'all') return all;
    return all.filter((x) => isAssignedTo(x, me));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, tab, userId, me.positionId, me.role]);

  const mine = all.filter((x) => isAssignedTo(x, me));
  const doneCount = mine.filter((x) => x.status === 'done').length;
  const toApprove = all.filter((x) => x.status === 'awaiting_approval').length;
  // open first: overdue, then pending/in progress, then awaiting, done last
  const sorted = [...visible].sort((a, b) => rank(a) - rank(b));
  const groups = groupTasks(sorted, checklists);

  return (
    <div>
      <PageHeader
        title={t().tasks.title}
        subtitle={mine.length > 0 ? fmt(t().tasks.progress, { done: doneCount, total: mine.length }) : undefined}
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

      {mine.length > 0 && (
        <div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(doneCount / mine.length) * 100}%` }} />
        </div>
      )}

      {isManager && (
        <div className="mb-4 inline-flex rounded-lg bg-slate-100 p-1 text-sm">
          {(
            [
              ['mine', t().tasks.mine],
              ['all', t().tasks.allTasks],
              ['approve', `${t().tasks.toApprove}${toApprove ? ` (${toApprove})` : ''}`],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              className={cx('rounded-md px-3 py-1.5 font-medium', tab === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600')}
              onClick={() => setTab(k)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState>{tab === 'mine' ? t().tasks.empty : t().tasks.emptyAll}</EmptyState>
      ) : (
        groups.map((g) => (
          <section key={g.key}>
            <SectionTitle>
              {g.title}{' '}
              <span className="font-normal normal-case text-slate-400">
                {g.tasks.filter((x) => x.status === 'done').length}/{g.tasks.length}
              </span>
            </SectionTitle>
            <div className="space-y-2">
              {g.tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  canWork={isManager || isAssignedTo(task, me)}
                  onOpen={() => setParams({ task: task.id })}
                />
              ))}
            </div>
          </section>
        ))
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
    </div>
  );
}

function rank(x: Task) {
  if (isOverdue(x)) return 0;
  if (x.status === 'in_progress') return 1;
  if (x.status === 'pending') return 2;
  if (x.status === 'awaiting_approval') return 3;
  return 4;
}
