import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useUserId } from '@/app/auth';
import { useCurrentLocation, useMembers } from '@/app/location';
import { PhotoPicker, StoredPhoto } from '@/components/Photo';
import { Badge, Button, Card, cx, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, Textarea, useToast, type Tone } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime, newRequestId } from '@/lib/format';
import { supabase, type Enums, type Tables } from '@/lib/supabase';

type Issue = Tables<'issues'>;
type IssueStatus = Enums<'issue_status'>;
const CATEGORIES = ['equipment', 'supplies', 'hygiene', 'safety', 'other'] as const;
const statusTone: Record<IssueStatus, Tone> = { open: 'amber', in_progress: 'blue', resolved: 'green' };

export function NewIssueModal({ open, onClose, initialTitle = '', initialDescription = '' }: { open: boolean; onClose: () => void; initialTitle?: string; initialDescription?: string }) {
  const { locationId } = useCurrentLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const blank = { title: '', description: '', category: 'equipment' as (typeof CATEGORIES)[number], priority: 'normal' as Enums<'task_priority'>, photo: null as string | null };
  const [f, setF] = useState(blank);
  const [requestId, setRequestId] = useState(newRequestId);
  useEffect(() => {
    if (open) {
      setF({ ...blank, title: initialTitle, description: initialDescription });
      setRequestId(newRequestId());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const m = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.rpc('create_issue', {
          p_location: locationId,
          p_title: f.title,
          p_description: f.description,
          p_category: f.category,
          p_priority: f.priority,
          p_photo_path: f.photo ?? undefined,
          p_client_request_id: requestId,
        }),
      ),
    onSuccess: () => {
      toast.ok(t().issues.sent);
      void qc.invalidateQueries({ queryKey: ['issues'] });
      onClose();
    },
    onError: toast.error,
  });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t().issues.new}
      footer={
        <Button size="lg" loading={m.isPending} disabled={f.title.trim().length < 2} onClick={() => m.mutate()}>
          {t().issues.new}
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label={t().issues.issueTitle}>
          <Input maxLength={200} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} autoFocus />
        </Field>
        <Field label={`${t().issues.description} (${t().common.optional})`}>
          <Textarea maxLength={3000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t().issues.category}>
            <Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as (typeof CATEGORIES)[number] })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{t().issues.categories[c]}</option>)}
            </Select>
          </Field>
          <Field label={t().issues.priority}>
            <Select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Enums<'task_priority'> })}>
              {(['low', 'normal', 'high'] as const).map((p) => <option key={p} value={p}>{t().priority[p]}</option>)}
            </Select>
          </Field>
        </div>
        <PhotoPicker locationId={locationId} kind="issues" value={f.photo} onChange={(photo) => setF({ ...f, photo })} />
      </div>
    </Modal>
  );
}

function IssueDetailModal({ issue, onClose }: { issue: Issue | null; onClose: () => void }) {
  const { isManager } = useCurrentLocation();
  const userId = useUserId();
  const { active, nameOf } = useMembers();
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState<IssueStatus>('open');
  const [assignee, setAssignee] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (issue) {
      setStatus(issue.status);
      setAssignee(issue.assigned_to ?? '');
      setNote('');
    }
  }, [issue]);
  const events = useQuery({
    queryKey: ['issues', 'events', issue?.id],
    enabled: !!issue,
    queryFn: async () => unwrap(await supabase.from('issue_events').select('*').eq('issue_id', issue!.id).order('created_at')),
  });
  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.rpc('update_issue', {
          p_issue: issue!.id,
          p_status: status,
          p_assigned_to: (assignee || null) as string,
          p_note: note || undefined,
        }),
      ),
    onSuccess: () => {
      toast.ok(t().common.saved);
      void qc.invalidateQueries({ queryKey: ['issues'] });
      onClose();
    },
    onError: toast.error,
  });
  const canEdit = !!issue && (isManager || issue.assigned_to === userId);

  return (
    <Modal open={!!issue} onClose={onClose} title={issue?.title ?? ''} wide>
      {issue && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Badge tone={statusTone[issue.status]}>{t().issues.status[issue.status]}</Badge>
            <Badge>{t().issues.categories[issue.category as (typeof CATEGORIES)[number]] ?? issue.category}</Badge>
            {issue.priority === 'high' && <Badge tone="red">{t().priority.high}</Badge>}
          </div>
          <div className="text-sm text-stone-500">
            {t().issues.reportedBy}: {nameOf(issue.reported_by)} · {fmtDateTime(issue.created_at)}
          </div>
          {issue.description && <p className="whitespace-pre-wrap text-sm">{issue.description}</p>}
          {issue.photo_path && <StoredPhoto path={issue.photo_path} />}

          {canEdit && (
            <Card className="space-y-3 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t().issues.statusLabel}>
                  <Select value={status} onChange={(e) => setStatus(e.target.value as IssueStatus)}>
                    {(['open', 'in_progress', 'resolved'] as const).map((s) => <option key={s} value={s}>{t().issues.status[s]}</option>)}
                  </Select>
                </Field>
                <Field label={t().issues.assignedTo}>
                  <Select value={assignee} disabled={!isManager} onChange={(e) => setAssignee(e.target.value)}>
                    <option value="">{t().issues.nobody}</option>
                    {active.map((m) => <option key={m.user_id} value={m.user_id}>{m.profiles?.full_name || '—'}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label={`${t().issues.addNote} (${t().common.optional})`}>
                <Textarea maxLength={1000} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <Button loading={save.isPending} onClick={() => save.mutate()}>{t().issues.update}</Button>
            </Card>
          )}

          <div>
            <h3 className="mb-2 text-sm font-semibold text-stone-700">{t().common.history}</h3>
            <ol className="space-y-1.5 border-l-2 border-stone-100 pl-3 text-sm">
              {(events.data ?? []).map((e) => (
                <li key={e.id} className="text-stone-600">
                  <span className="text-xs text-stone-400">{fmtDateTime(e.created_at)}</span> ·{' '}
                  <b className="text-stone-800">{nameOf(e.actor_id)}</b> {(t().issues.events as Record<string, string>)[e.type] ?? e.type}
                  {e.to_status && e.type !== 'created' && <> → {t().issues.status[e.to_status]}</>}
                  {e.note && <span className="text-stone-500"> – {e.note}</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function IssuesPage() {
  const { locationId } = useCurrentLocation();
  const { nameOf } = useMembers();
  const [params, setParams] = useSearchParams();
  const [newOpen, setNewOpen] = useState(false);
  const [filter, setFilter] = useState<'active' | IssueStatus>('active');
  const q = useQuery({
    queryKey: ['issues', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(await supabase.from('issues').select('*').eq('location_id', locationId).order('created_at', { ascending: false }).limit(200)),
  });
  const all = q.data ?? [];
  const list = all.filter((i) => (filter === 'active' ? i.status !== 'resolved' : i.status === filter));
  const selected = all.find((i) => i.id === params.get('issue')) ?? null;

  return (
    <div>
      <PageHeader
        title={t().issues.title}
        actions={<Button size="lg" icon={<Plus className="size-5" />} onClick={() => setNewOpen(true)}>{t().issues.new}</Button>}
      />
      <div className="mb-4 inline-flex rounded-lg bg-stone-100 p-1 text-sm">
        {(['active', 'open', 'in_progress', 'resolved'] as const).map((k) => (
          <button
            key={k}
            className={cx('rounded-md px-3 py-1.5 font-medium', filter === k ? 'bg-white shadow-sm' : 'text-stone-600')}
            onClick={() => setFilter(k)}
          >
            {k === 'active' ? t().common.all : t().issues.status[k]}
          </button>
        ))}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState>{t().issues.empty}</EmptyState>
      ) : (
        <div className="space-y-2">
          {list.map((i) => (
            <button key={i.id} className="block w-full text-left" onClick={() => setParams({ issue: i.id })}>
              <Card className="flex items-center gap-3 p-3 hover:ring-stone-300">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{i.title}</div>
                  <div className="text-xs text-stone-500">
                    {nameOf(i.reported_by)} · {fmtDateTime(i.created_at)}
                    {i.assigned_to && ` · ${t().issues.assignedTo}: ${nameOf(i.assigned_to)}`}
                  </div>
                </div>
                {i.priority === 'high' && <Badge tone="red">{t().priority.high}</Badge>}
                <Badge tone={statusTone[i.status]}>{t().issues.status[i.status]}</Badge>
              </Card>
            </button>
          ))}
        </div>
      )}
      <NewIssueModal open={newOpen} onClose={() => setNewOpen(false)} />
      <IssueDetailModal issue={selected} onClose={() => setParams({})} />
    </div>
  );
}
