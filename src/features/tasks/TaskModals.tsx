import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCurrentLocation, useMembers, usePositions, type Role } from '@/app/location';
import { StoredPhoto } from '@/components/Photo';
import { Alert, Badge, Button, Checkbox, ErrorState, Field, Input, Loading, Modal, Select, Textarea, useConfirm, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime, isoToLocalInput, localInputToIso, newRequestId } from '@/lib/format';
import { supabase, type Enums } from '@/lib/supabase';
import { StatusBadge } from './TaskCard';
import { useTaskActions, useTaskDetail, type Task } from './api';

// ---------------------------------------------------------------- assignment picker (shared)
export type Assignment = { userId: string | null; positionId: string | null; role: Role | null };

export function AssignPicker({ value, onChange }: { value: Assignment; onChange: (v: Assignment) => void }) {
  const { active } = useMembers();
  const positions = usePositions().data ?? [];
  const mode = value.userId ? 'user' : value.positionId ? 'position' : value.role ? 'role' : 'all';
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Select
        value={mode}
        onChange={(e) => {
          const m = e.target.value;
          onChange({
            userId: m === 'user' ? (active[0]?.user_id ?? null) : null,
            positionId: m === 'position' ? (positions[0]?.id ?? null) : null,
            role: m === 'role' ? 'employee' : null,
          });
        }}
      >
        <option value="all">{t().tasks.assignEveryone}</option>
        <option value="user">{t().tasks.assignUser}</option>
        {positions.length > 0 && <option value="position">{t().tasks.assignPosition}</option>}
        <option value="role">{t().tasks.assignRole}</option>
      </Select>
      {mode === 'user' && (
        <Select value={value.userId ?? ''} onChange={(e) => onChange({ ...value, userId: e.target.value })}>
          {active.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {m.profiles?.full_name || '—'}
            </option>
          ))}
        </Select>
      )}
      {mode === 'position' && (
        <Select value={value.positionId ?? ''} onChange={(e) => onChange({ ...value, positionId: e.target.value })}>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
      {mode === 'role' && (
        <Select value={value.role ?? 'employee'} onChange={(e) => onChange({ ...value, role: e.target.value as Role })}>
          {(['employee', 'manager', 'owner'] as const).map((r) => (
            <option key={r} value={r}>
              {t().roles[r]}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}

export function useAssignmentLabel() {
  const { nameOf } = useMembers();
  const positions = usePositions().data ?? [];
  return (a: { assign_user_id: string | null; assign_position_id: string | null; assign_role: Enums<'member_role'> | null }) =>
    a.assign_user_id
      ? nameOf(a.assign_user_id)
      : a.assign_position_id
        ? (positions.find((p) => p.id === a.assign_position_id)?.name ?? '—')
        : a.assign_role
          ? t().roles[a.assign_role]
          : t().common.everyone;
}

// ---------------------------------------------------------------- create / edit
export function TaskFormModal({ open, onClose, task, date }: { open: boolean; onClose: () => void; task?: Task | null; date: string }) {
  const { locationId } = useCurrentLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const empty = {
    title: '',
    description: '',
    dueAt: '',
    priority: 'normal' as Enums<'task_priority'>,
    requiresPhoto: false,
    requiresApproval: false,
    assign: { userId: null, positionId: null, role: null } as Assignment,
  };
  const [f, setF] = useState(empty);
  const [requestId, setRequestId] = useState(newRequestId);

  useEffect(() => {
    if (!open) return;
    setRequestId(newRequestId());
    setF(
      task
        ? {
            title: task.title,
            description: task.description,
            dueAt: isoToLocalInput(task.due_at),
            priority: task.priority,
            requiresPhoto: task.requires_photo,
            requiresApproval: task.requires_approval,
            assign: { userId: task.assign_user_id, positionId: task.assign_position_id, role: task.assign_role },
          }
        : empty,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task]);

  const save = useMutation({
    mutationFn: async () => {
      const common = {
        p_title: f.title,
        p_description: f.description,
        p_due_at: localInputToIso(f.dueAt) ?? undefined,
        p_assign_user: f.assign.userId ?? undefined,
        p_assign_position: f.assign.positionId ?? undefined,
        p_assign_role: f.assign.role ?? undefined,
        p_priority: f.priority,
        p_requires_photo: f.requiresPhoto,
        p_requires_approval: f.requiresApproval,
      };
      if (task) {
        return unwrap(
          await supabase.rpc('update_task', {
            ...common,
            p_task: task.id,
            p_due_at: localInputToIso(f.dueAt) as string,
            p_assign_user: f.assign.userId as string,
            p_assign_position: f.assign.positionId as string,
            p_assign_role: f.assign.role as Role,
          }),
        );
      }
      return unwrap(
        await supabase.rpc('create_task', {
          ...common,
          p_location: locationId,
          p_task_date: f.dueAt ? undefined : date,
          p_client_request_id: requestId,
        }),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      toast.ok(t().common.saved);
      onClose();
    },
    onError: toast.error,
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? t().common.edit : t().tasks.new}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t().common.cancel}
          </Button>
          <Button loading={save.isPending} disabled={!f.title.trim()} onClick={() => save.mutate()}>
            {t().common.save}
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={t().tasks.taskTitle}>
          <Input required maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus />
        </Field>
        <Field label={`${t().tasks.description} (${t().common.optional})`}>
          <Textarea maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t().tasks.dueAt}>
            <Input type="datetime-local" value={f.dueAt} onChange={(e) => setF({ ...f, dueAt: e.target.value })} />
          </Field>
          <Field label={t().tasks.priority}>
            <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Enums<'task_priority'> })}>
              {(['low', 'normal', 'high'] as const).map((p) => (
                <option key={p} value={p}>
                  {t().priority[p]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t().tasks.assignTo}>
          <AssignPicker value={f.assign} onChange={(assign) => setF({ ...f, assign })} />
        </Field>
        <div className="flex flex-col gap-2">
          <Checkbox label={t().tasks.requiresPhoto} checked={f.requiresPhoto} onChange={(v) => setF({ ...f, requiresPhoto: v })} />
          <Checkbox label={t().tasks.requiresApproval} checked={f.requiresApproval} onChange={(v) => setF({ ...f, requiresApproval: v })} />
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- detail
export function TaskDetailModal({ taskId, onClose, onEdit }: { taskId: string | null; onClose: () => void; onEdit: (t: Task) => void }) {
  const q = useTaskDetail(taskId);
  const { isManager } = useCurrentLocation();
  const { nameOf } = useMembers();
  const assignment = useAssignmentLabel();
  const { comment, reopen, remove, start } = useTaskActions();
  const toast = useToast();
  const [body, setBody] = useState('');
  const [requestId, setRequestId] = useState(newRequestId);
  const [confirm, confirmDialog] = useConfirm();
  const task = q.data?.task;

  return (
    <Modal open={!!taskId} onClose={onClose} title={task?.title ?? t().common.details} wide>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : task ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge task={task} />
            <Badge>{t().priority[task.priority]}</Badge>
            <Badge tone="brand">{assignment(task)}</Badge>
            {task.due_at && <Badge tone="amber">{t().tasks.dueAt}: {fmtDateTime(task.due_at)}</Badge>}
          </div>
          {task.description && <p className="whitespace-pre-wrap text-sm text-stone-700">{task.description}</p>}
          {task.rejection_note && task.status !== 'done' && <Alert tone="amber">{t().tasks.rejectedNote}: {task.rejection_note}</Alert>}
          {task.completion_note && (
            <div className="text-sm">
              <span className="font-medium">{t().common.note}:</span> {task.completion_note}
            </div>
          )}
          {task.photo_path && <StoredPhoto path={task.photo_path} />}

          <div className="flex flex-wrap gap-2">
            {task.status === 'pending' && (
              <Button variant="secondary" size="sm" loading={start.isPending} onClick={() => start.mutate(task.id, { onError: toast.error })}>
                {t().tasks.start}
              </Button>
            )}
            {isManager && task.status !== 'done' && (
              <Button variant="secondary" size="sm" onClick={() => onEdit(task)}>
                {t().common.edit}
              </Button>
            )}
            {isManager && task.status !== 'pending' && (
              <Button variant="secondary" size="sm" loading={reopen.isPending} onClick={() => reopen.mutate(task.id, { onError: toast.error })}>
                {t().tasks.reopen}
              </Button>
            )}
            {isManager && task.status !== 'done' && (
              <Button
                variant="ghost"
                size="sm"
                className="text-red-600"
                onClick={async () => {
                  if (await confirm(task.title, true)) remove.mutate(task.id, { onSuccess: onClose, onError: toast.error });
                }}
              >
                {t().common.delete}
              </Button>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-stone-700">{t().common.history}</h3>
            <ol className="space-y-1.5 border-l-2 border-stone-100 pl-3 text-sm">
              {q.data!.events.map((e) => (
                <li key={e.id} className="text-stone-600">
                  <span className="text-xs text-stone-400">{fmtDateTime(e.created_at)}</span> ·{' '}
                  <span className="font-medium text-stone-800">{nameOf(e.actor_id)}</span>{' '}
                  {(t().tasks.events as Record<string, string>)[e.type] ?? e.type}
                  {e.note && <span className="text-stone-500"> – {e.note}</span>}
                </li>
              ))}
              {q.data!.events.length === 0 && <li className="text-stone-400">{t().common.none}</li>}
            </ol>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-stone-700">{t().tasks.comments}</h3>
            <ul className="mb-3 space-y-2">
              {q.data!.comments.map((c) => (
                <li key={c.id} className="rounded-lg bg-stone-50 px-3 py-2 text-sm">
                  <div className="text-xs text-stone-500">
                    {nameOf(c.author_id)} · {fmtDateTime(c.created_at)}
                  </div>
                  <div className="whitespace-pre-wrap">{c.body}</div>
                </li>
              ))}
            </ul>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!body.trim()) return;
                comment.mutate(
                  { id: task.id, body, requestId },
                  {
                    onSuccess: () => {
                      setBody('');
                      setRequestId(newRequestId());
                    },
                    onError: toast.error,
                  },
                );
              }}
            >
              <Input placeholder={t().tasks.addComment} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
              <Button type="submit" loading={comment.isPending} icon={<Send className="size-4" />} aria-label={t().tasks.addComment} />
            </form>
          </div>
        </div>
      ) : null}
      {confirmDialog}
    </Modal>
  );
}
