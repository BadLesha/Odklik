import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useUserId } from '@/app/auth';
import { useCurrentLocation } from '@/app/location';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  cx,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  SectionTitle,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { todayIn } from '@/lib/format';
import { supabase, type Enums, type Tables } from '@/lib/supabase';
import { TaskCard } from '@/features/tasks/TaskCard';
import { AssignPicker, TaskDetailModal, useAssignmentLabel, type Assignment } from '@/features/tasks/TaskModals';
import { isAssignedTo, useTasksForDate } from '@/features/tasks/api';
import { groupTasks, useChecklists } from '@/features/tasks/MyTasksPage';

type Template = Tables<'task_templates'>;
type Checklist = Tables<'checklists'>;
type DayPart = Enums<'day_part'>;

function useTemplates() {
  const { locationId } = useCurrentLocation();
  return useQuery({
    queryKey: ['templates', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(await supabase.from('task_templates').select('*').eq('location_id', locationId).order('sort').order('created_at')),
  });
}

/** After template changes, make sure today's instances exist and lists refresh. */
function useAfterTemplateChange() {
  const qc = useQueryClient();
  const { locationId } = useCurrentLocation();
  return async () => {
    await supabase.rpc('ensure_today', { p_location: locationId });
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['templates'] }),
      qc.invalidateQueries({ queryKey: ['checklists'] }),
      qc.invalidateQueries({ queryKey: ['tasks'] }),
    ]);
  };
}

const weekdaysLabel = (days: number[]) =>
  days.length === 7 ? t().checklists.daily : days.map((d) => t().weekdaysShort[d - 1]).join(', ');

// ---------------------------------------------------------------- template form
function TemplateFormModal({
  open,
  onClose,
  template,
  checklistId,
}: {
  open: boolean;
  onClose: () => void;
  template: Template | null;
  checklistId: string | null;
}) {
  const { locationId } = useCurrentLocation();
  const checklists = useChecklists().data ?? [];
  const after = useAfterTemplateChange();
  const toast = useToast();
  const blank = {
    title: '',
    description: '',
    checklist_id: checklistId,
    recurrence: 'daily' as 'daily' | 'weekly',
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    due_time: '',
    priority: 'normal' as Enums<'task_priority'>,
    requires_photo: false,
    requires_approval: false,
    assign: { userId: null, positionId: null, role: null } as Assignment,
  };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (!open) return;
    setF(
      template
        ? {
            title: template.title,
            description: template.description,
            checklist_id: template.checklist_id,
            recurrence: template.recurrence as 'daily' | 'weekly',
            weekdays: template.weekdays,
            due_time: template.due_time?.slice(0, 5) ?? '',
            priority: template.priority,
            requires_photo: template.requires_photo,
            requires_approval: template.requires_approval,
            assign: { userId: template.assign_user_id, positionId: template.assign_position_id, role: template.assign_role },
          }
        : { ...blank, checklist_id: checklistId },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, template, checklistId]);

  const save = useMutation({
    mutationFn: async () => {
      if (f.weekdays.length === 0) throw new Error('required');
      const row = {
        location_id: locationId,
        title: f.title.trim(),
        description: f.description,
        checklist_id: f.checklist_id,
        recurrence: f.recurrence,
        weekdays: f.recurrence === 'daily' ? [1, 2, 3, 4, 5, 6, 7] : [...f.weekdays].sort(),
        due_time: f.due_time || null,
        priority: f.priority,
        requires_photo: f.requires_photo,
        requires_approval: f.requires_approval,
        assign_user_id: f.assign.userId,
        assign_position_id: f.assign.positionId,
        assign_role: f.assign.role,
      };
      if (template) unwrap(await supabase.from('task_templates').update(row).eq('id', template.id).select().single());
      else unwrap(await supabase.from('task_templates').insert(row).select().single());
    },
    onSuccess: async () => {
      await after();
      toast.ok(t().common.saved);
      onClose();
    },
    onError: toast.error,
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={template ? t().common.edit : checklistId ? t().checklists.addItem : t().checklists.newRecurring}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t().common.cancel}</Button>
          <Button loading={save.isPending} disabled={!f.title.trim()} onClick={() => save.mutate()}>{t().common.save}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t().tasks.taskTitle}>
          <Input maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus />
        </Field>
        <Field label={`${t().tasks.description} (${t().common.optional})`}>
          <Textarea maxLength={2000} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t().nav.checklists}>
            <Select value={f.checklist_id ?? ''} onChange={(e) => setF({ ...f, checklist_id: e.target.value || null })}>
              <option value="">{t().checklists.recurring}</option>
              {checklists.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </Field>
          <Field label={t().checklists.dueTime}>
            <Input type="time" value={f.due_time} onChange={(e) => setF({ ...f, due_time: e.target.value })} />
          </Field>
        </div>
        <Field label={t().checklists.recurrence}>
          <Select value={f.recurrence} onChange={(e) => setF({ ...f, recurrence: e.target.value as 'daily' | 'weekly' })}>
            <option value="daily">{t().checklists.daily}</option>
            <option value="weekly">{t().checklists.weekly}</option>
          </Select>
        </Field>
        {f.recurrence === 'weekly' && (
          <div className="flex flex-wrap gap-1.5">
            {t().weekdaysShort.map((d, i) => {
              const n = i + 1;
              const on = f.weekdays.includes(n);
              return (
                <button
                  key={d}
                  type="button"
                  className={cx('h-9 w-11 rounded-lg text-sm font-medium ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-600 ring-slate-300')}
                  onClick={() => setF({ ...f, weekdays: on ? f.weekdays.filter((x) => x !== n) : [...f.weekdays, n] })}
                >
                  {d}
                </button>
              );
            })}
          </div>
        )}
        <Field label={t().tasks.assignTo}>
          <AssignPicker value={f.assign} onChange={(assign) => setF({ ...f, assign })} />
        </Field>
        <Field label={t().tasks.priority}>
          <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Enums<'task_priority'> })}>
            {(['low', 'normal', 'high'] as const).map((p) => <option key={p} value={p}>{t().priority[p]}</option>)}
          </Select>
        </Field>
        <div className="flex flex-col gap-2">
          <Checkbox label={t().tasks.requiresPhoto} checked={f.requires_photo} onChange={(v) => setF({ ...f, requires_photo: v })} />
          <Checkbox label={t().tasks.requiresApproval} checked={f.requires_approval} onChange={(v) => setF({ ...f, requires_approval: v })} />
        </div>
        {template && <Alert tone="blue">{t().checklists.changesApplyNote}</Alert>}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- checklist form
function ChecklistFormModal({ open, onClose, checklist }: { open: boolean; onClose: () => void; checklist: Checklist | null }) {
  const { locationId } = useCurrentLocation();
  const after = useAfterTemplateChange();
  const toast = useToast();
  const [name, setName] = useState('');
  const [dayPart, setDayPart] = useState<DayPart>('opening');
  useEffect(() => {
    if (open) {
      setName(checklist?.name ?? '');
      setDayPart(checklist?.day_part ?? 'opening');
    }
  }, [open, checklist]);
  const save = useMutation({
    mutationFn: async () => {
      if (checklist) unwrap(await supabase.from('checklists').update({ name: name.trim(), day_part: dayPart }).eq('id', checklist.id).select());
      else unwrap(await supabase.from('checklists').insert({ location_id: locationId, name: name.trim(), day_part: dayPart, sort: Date.now() % 100000 }).select());
    },
    onSuccess: async () => {
      await after();
      onClose();
    },
    onError: toast.error,
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={checklist ? t().common.edit : t().checklists.newChecklist}
      footer={<Button loading={save.isPending} disabled={!name.trim()} onClick={() => save.mutate()}>{t().common.save}</Button>}
    >
      <div className="space-y-4">
        <Field label={t().checklists.name}>
          <Input maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label={t().checklists.dayPart}>
          <Select value={dayPart} onChange={(e) => setDayPart(e.target.value as DayPart)}>
            {(['opening', 'during', 'closing', 'anytime'] as const).map((d) => <option key={d} value={d}>{t().dayPart[d]}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- management view
function ManageTemplates() {
  const checklistsQ = useChecklists();
  const templatesQ = useTemplates();
  const assignment = useAssignmentLabel();
  const after = useAfterTemplateChange();
  const toast = useToast();
  const [tplModal, setTplModal] = useState<{ template: Template | null; checklistId: string | null } | null>(null);
  const [clModal, setClModal] = useState<{ checklist: Checklist | null } | null>(null);

  const toggleTemplate = useMutation({
    mutationFn: async (x: Template) => unwrap(await supabase.from('task_templates').update({ active: !x.active }).eq('id', x.id).select()),
    onSuccess: after,
    onError: toast.error,
  });
  const toggleChecklist = useMutation({
    mutationFn: async (x: Checklist) => unwrap(await supabase.from('checklists').update({ active: !x.active }).eq('id', x.id).select()),
    onSuccess: after,
    onError: toast.error,
  });

  if (checklistsQ.isLoading || templatesQ.isLoading) return <Loading />;
  if (checklistsQ.error || templatesQ.error)
    return <ErrorState error={checklistsQ.error ?? templatesQ.error} onRetry={() => { checklistsQ.refetch(); templatesQ.refetch(); }} />;
  const checklists = checklistsQ.data ?? [];
  const templates = templatesQ.data ?? [];

  const row = (x: Template) => (
    <li key={x.id} className={cx('flex items-center gap-3 px-4 py-2.5', !x.active && 'opacity-50')}>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{x.title}</div>
        <div className="mt-0.5 flex flex-wrap gap-1.5 text-xs text-slate-500">
          <span>{weekdaysLabel(x.weekdays)}</span>
          {x.due_time && <span>· {x.due_time.slice(0, 5)}</span>}
          <span>· {assignment(x)}</span>
          {x.priority === 'high' && <Badge tone="red">{t().priority.high}</Badge>}
          {x.requires_photo && <Badge tone="blue">{t().common.photo}</Badge>}
          {x.requires_approval && <Badge tone="violet">✓</Badge>}
          {!x.active && <Badge>{t().checklists.inactive}</Badge>}
        </div>
      </div>
      <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} aria-label={t().common.edit} onClick={() => setTplModal({ template: x, checklistId: x.checklist_id })} />
      <Button size="sm" variant="ghost" icon={<Power className="size-4" />} aria-label={x.active ? t().checklists.deactivate : t().checklists.activate} onClick={() => toggleTemplate.mutate(x)} />
    </li>
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button icon={<Plus className="size-4" />} onClick={() => setClModal({ checklist: null })}>{t().checklists.newChecklist}</Button>
        <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setTplModal({ template: null, checklistId: null })}>
          {t().checklists.newRecurring}
        </Button>
      </div>
      {checklists.length === 0 && templates.length === 0 && <EmptyState>{t().checklists.empty}</EmptyState>}
      <div className="space-y-4">
        {checklists.map((c) => {
          const items = templates.filter((x) => x.checklist_id === c.id);
          return (
            <Card key={c.id} className={cx(!c.active && 'opacity-60')}>
              <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
                <div className="flex-1">
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-xs text-slate-500">{t().dayPart[c.day_part]}{!c.active && ` · ${t().checklists.inactive}`}</div>
                </div>
                <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} aria-label={t().common.edit} onClick={() => setClModal({ checklist: c })} />
                <Button size="sm" variant="ghost" icon={<Power className="size-4" />} aria-label={t().checklists.deactivate} onClick={() => toggleChecklist.mutate(c)} />
                <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setTplModal({ template: null, checklistId: c.id })}>
                  {t().checklists.addItem}
                </Button>
              </div>
              {items.length ? <ul className="divide-y divide-slate-100">{items.map(row)}</ul> : <div className="px-4 py-3 text-sm text-slate-400">{t().checklists.noItems}</div>}
            </Card>
          );
        })}
        {templates.some((x) => !x.checklist_id) && (
          <Card>
            <div className="border-b border-slate-100 px-4 py-3 font-semibold">{t().checklists.recurring}</div>
            <ul className="divide-y divide-slate-100">{templates.filter((x) => !x.checklist_id).map(row)}</ul>
          </Card>
        )}
      </div>
      <TemplateFormModal open={!!tplModal} onClose={() => setTplModal(null)} template={tplModal?.template ?? null} checklistId={tplModal?.checklistId ?? null} />
      <ChecklistFormModal open={!!clModal} onClose={() => setClModal(null)} checklist={clModal?.checklist ?? null} />
    </div>
  );
}

// ---------------------------------------------------------------- today view
function TodayChecklists() {
  const { location, current, role, isManager } = useCurrentLocation();
  const userId = useUserId();
  const [params, setParams] = useSearchParams();
  const q = useTasksForDate(todayIn(location?.timezone ?? 'Europe/Bratislava'));
  const checklists = useChecklists().data ?? [];
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const me = { userId, positionId: current?.position_id ?? null, role };
  const groups = groupTasks((q.data ?? []).filter((x) => x.checklist_id), checklists);
  if (groups.length === 0) return <EmptyState>{t().checklists.empty}</EmptyState>;
  return (
    <div>
      {groups.map((g) => {
        const done = g.tasks.filter((x) => x.status === 'done').length;
        return (
          <section key={g.key}>
            <SectionTitle>
              {g.title} <span className="font-normal normal-case text-slate-400">{done}/{g.tasks.length}</span>
            </SectionTitle>
            <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full bg-emerald-500" style={{ width: `${(done / g.tasks.length) * 100}%` }} />
            </div>
            <div className="space-y-2">
              {g.tasks.map((task) => (
                <TaskCard key={task.id} task={task} canWork={isManager || isAssignedTo(task, me)} onOpen={() => setParams({ task: task.id })} />
              ))}
            </div>
          </section>
        );
      })}
      <TaskDetailModal taskId={params.get('task')} onClose={() => setParams({})} onEdit={() => setParams({})} />
    </div>
  );
}

export function ChecklistsPage() {
  const { isManager } = useCurrentLocation();
  const [tab, setTab] = useState<'today' | 'manage'>('today');
  return (
    <div>
      <PageHeader
        title={t().checklists.title}
        actions={
          isManager && (
            <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm">
              {(['today', 'manage'] as const).map((k) => (
                <button
                  key={k}
                  className={cx('rounded-md px-3 py-1.5 font-medium', tab === k ? 'bg-white shadow-sm' : 'text-slate-600')}
                  onClick={() => setTab(k)}
                >
                  {k === 'today' ? t().checklists.today : t().checklists.manage}
                </button>
              ))}
            </div>
          )
        }
      />
      {tab === 'today' || !isManager ? <TodayChecklists /> : <ManageTemplates />}
    </div>
  );
}
