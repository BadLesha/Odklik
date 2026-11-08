import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentLocation } from '@/app/location';
import { useUserId } from '@/app/auth';
import { unwrap } from '@/lib/errors';
import { supabase, type Enums, type Tables } from '@/lib/supabase';
import type { Tone } from '@/components/ui';

export type Task = Omit<Tables<'tasks'>, 'can_work_on' | 'task_assignees'>;
export type TaskStatus = Enums<'task_status'> | 'overdue';

export function isOverdue(task: Pick<Task, 'due_at' | 'status'>, now = Date.now()): boolean {
  return !!task.due_at && (task.status === 'pending' || task.status === 'in_progress') && new Date(task.due_at).getTime() < now;
}

export function displayStatus(task: Pick<Task, 'due_at' | 'status'>, now = Date.now()): TaskStatus {
  return isOverdue(task, now) ? 'overdue' : task.status;
}

export const statusTone: Record<TaskStatus, Tone> = {
  pending: 'slate',
  in_progress: 'blue',
  awaiting_approval: 'violet',
  done: 'green',
  overdue: 'red',
};

/** Mirrors the SQL function `task_assignees` for client-side filtering ("Moje úlohy"). */
export function isAssignedTo(
  task: Pick<Task, 'assign_user_id' | 'assign_position_id' | 'assign_role'>,
  me: { userId: string; positionId: string | null; role: Enums<'member_role'> },
): boolean {
  if (task.assign_user_id) return task.assign_user_id === me.userId;
  if (task.assign_position_id) return task.assign_position_id === me.positionId;
  if (task.assign_role) return task.assign_role === me.role;
  return true;
}

export function useTasksForDate(date: string) {
  const { locationId } = useCurrentLocation();
  return useQuery({
    queryKey: ['tasks', locationId, date],
    enabled: !!locationId && !!date,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('tasks')
          .select('*')
          .eq('location_id', locationId)
          .eq('task_date', date)
          .order('due_at', { ascending: true, nullsFirst: false })
          .order('created_at'),
      ),
  });
}

export function useTaskDetail(taskId: string | null) {
  return useQuery({
    queryKey: ['tasks', 'detail', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const [task, events, comments] = await Promise.all([
        supabase.from('tasks').select('*').eq('id', taskId!).single(),
        supabase.from('task_events').select('*').eq('task_id', taskId!).order('created_at'),
        supabase.from('task_comments').select('*').eq('task_id', taskId!).order('created_at'),
      ]);
      return { task: unwrap(task), events: unwrap(events), comments: unwrap(comments) };
    },
  });
}

/** Writes the returned row into every cached task list, so the UI updates instantly. */
function usePatchTaskCache() {
  const qc = useQueryClient();
  return (row: Task) => {
    qc.setQueriesData<Task[]>({ queryKey: ['tasks', row.location_id] }, (old) =>
      Array.isArray(old) ? old.map((x) => (x.id === row.id ? row : x)) : old,
    );
    void qc.invalidateQueries({ queryKey: ['tasks', 'detail', row.id] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
}

export function useTaskActions() {
  const patch = usePatchTaskCache();
  const qc = useQueryClient();
  const userId = useUserId();

  const start = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('start_task', { p_task: id })),
    onSuccess: patch,
  });
  const complete = useMutation({
    mutationFn: async (v: { id: string; note?: string; photoPath?: string }) =>
      unwrap(await supabase.rpc('complete_task', { p_task: v.id, p_note: v.note, p_photo_path: v.photoPath })),
    onSuccess: patch,
  });
  const review = useMutation({
    mutationFn: async (v: { id: string; approve: boolean; note?: string }) =>
      unwrap(await supabase.rpc('review_task', { p_task: v.id, p_approve: v.approve, p_note: v.note })),
    onSuccess: patch,
  });
  const reopen = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('reopen_task', { p_task: id })),
    onSuccess: patch,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('delete_task', { p_task: id })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
  });
  const comment = useMutation({
    mutationFn: async (v: { id: string; body: string; requestId: string }) =>
      unwrap(await supabase.rpc('add_task_comment', { p_task: v.id, p_body: v.body, p_client_request_id: v.requestId })),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['tasks', 'detail', v.id] }),
  });
  return { start, complete, review, reopen, remove, comment, userId };
}
