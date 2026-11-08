import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, Play } from 'lucide-react';
import { useState } from 'react';
import { useUserId } from '@/app/auth';
import { useCurrentLocation, useMembers } from '@/app/location';
import { Alert, Badge, Button, Card, Checkbox, EmptyState, ErrorState, Field, Loading, Modal, PageHeader, SectionTitle, Select, Textarea, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime, fmtTime, newRequestId, todayIn } from '@/lib/format';
import { supabase, type Tables } from '@/lib/supabase';
import { useChecklists } from '@/features/tasks/MyTasksPage';
import { useTasksForDate } from '@/features/tasks/api';

type Handover = Tables<'handovers'>;
type SnapshotTask = { id: string; title: string; status: string; priority: string };
type ClosingSummary = { total?: number; done?: number; open?: string[] };

export function useMyActiveShift() {
  const { locationId } = useCurrentLocation();
  const userId = useUserId();
  return useQuery({
    queryKey: ['shifts', 'mine-active', locationId, userId],
    enabled: !!locationId,
    queryFn: async () => {
      const rows = unwrap(
        await supabase.from('shifts').select('*, shift_members(user_id)').eq('location_id', locationId).eq('status', 'active').order('started_at', { ascending: false }),
      );
      return rows.find((s) => s.responsible_id === userId || s.shift_members.some((m) => m.user_id === userId)) ?? null;
    },
  });
}

export function useStartShift() {
  const { locationId } = useCurrentLocation();
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (shiftId?: string) => unwrap(await supabase.rpc('start_shift', { p_location: locationId, p_shift: shiftId })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shifts'] }),
    onError: toast.error,
  });
}

function HandoverDetails({ h }: { h: Handover }) {
  const open = (h.open_tasks as unknown as SnapshotTask[]) ?? [];
  const closing = (h.closing_summary as unknown as ClosingSummary) ?? {};
  return (
    <div className="mt-2 space-y-2 text-sm">
      {h.message && <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-slate-800">{h.message}</p>}
      {!!closing.total && (
        <div className="text-slate-600">
          {t().handover.closingChecklist}: <b>{closing.done}/{closing.total}</b>
          {closing.open && closing.open.length > 0 && <span className="text-slate-500"> – {closing.open.join(', ')}</span>}
        </div>
      )}
      <div>
        <div className="font-medium text-slate-700">{t().handover.openTasks} ({open.length})</div>
        {open.length === 0 ? (
          <div className="text-emerald-600">{t().handover.allDone}</div>
        ) : (
          <ul className="ml-4 list-disc text-slate-600">
            {open.slice(0, 15).map((x) => (
              <li key={x.id}>
                {x.title} <span className="text-xs text-slate-400">({(t().status as Record<string, string>)[x.status] ?? x.status})</span>
              </li>
            ))}
            {open.length > 15 && <li>… +{open.length - 15}</li>}
          </ul>
        )}
      </div>
      {h.accept_note && <div className="text-slate-600">💬 {h.accept_note}</div>}
    </div>
  );
}

export function HandoverPage() {
  const { location, locationId, isManager } = useCurrentLocation();
  const userId = useUserId();
  const { active, nameOf } = useMembers();
  const qc = useQueryClient();
  const toast = useToast();
  const shift = useMyActiveShift();
  const startShift = useStartShift();
  const today = todayIn(location?.timezone ?? 'Europe/Bratislava');
  const tasks = useTasksForDate(today).data ?? [];
  const checklists = useChecklists().data ?? [];

  const [message, setMessage] = useState('');
  const [important, setImportant] = useState(false);
  const [toUser, setToUser] = useState('');
  const [requestId, setRequestId] = useState(newRequestId);
  const [accepting, setAccepting] = useState<Handover | null>(null);
  const [acceptNote, setAcceptNote] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ['handovers', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(await supabase.from('handovers').select('*').eq('location_id', locationId).order('created_at', { ascending: false }).limit(50)),
  });

  const create = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.rpc('create_handover', {
          p_location: locationId,
          p_shift: (shift.data?.id ?? null) as string,
          p_message: message,
          p_important: important,
          p_to_user: toUser || undefined,
          p_client_request_id: requestId,
        }),
      ),
    onSuccess: () => {
      setMessage('');
      setImportant(false);
      setToUser('');
      setRequestId(newRequestId());
      toast.ok(t().handover.done);
      void qc.invalidateQueries({ queryKey: ['handovers'] });
      void qc.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: toast.error,
  });

  const accept = useMutation({
    mutationFn: async (h: Handover) => unwrap(await supabase.rpc('accept_handover', { p_handover: h.id, p_note: acceptNote || undefined })),
    onSuccess: () => {
      setAccepting(null);
      setAcceptNote('');
      toast.ok(t().handover.acceptedOk);
      void qc.invalidateQueries({ queryKey: ['handovers'] });
      void qc.invalidateQueries({ queryKey: ['shifts'] });
    },
    onError: toast.error,
  });

  const openTasks = tasks.filter((x) => x.status !== 'done');
  const closingIds = new Set(checklists.filter((c) => c.day_part === 'closing').map((c) => c.id));
  const closingTasks = tasks.filter((x) => x.checklist_id && closingIds.has(x.checklist_id));
  const closingDone = closingTasks.filter((x) => x.status === 'done').length;

  const all = list.data ?? [];
  const pending = all.filter((h) => !h.accepted_at && h.from_user_id !== userId && (!h.to_user_id || h.to_user_id === userId || isManager));

  return (
    <div>
      <PageHeader title={t().handover.title} />

      {pending.length > 0 && (
        <>
          <SectionTitle>{t().handover.pending}</SectionTitle>
          <div className="space-y-3">
            {pending.map((h) => (
              <Card key={h.id} className="border-l-4 border-amber-400 p-4">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold">{nameOf(h.from_user_id)}</span>
                  <span className="text-slate-400">{fmtDateTime(h.created_at)}</span>
                  {h.important && <Badge tone="red">{t().handover.important}</Badge>}
                </div>
                <HandoverDetails h={h} />
                <Button className="mt-3 w-full sm:w-auto" size="lg" icon={<CheckCircle2 className="size-5" />} onClick={() => setAccepting(h)}>
                  {t().handover.accept}
                </Button>
              </Card>
            ))}
          </div>
        </>
      )}

      <SectionTitle>{t().handover.new}</SectionTitle>
      <Card className="space-y-4 p-4">
        {shift.isLoading ? (
          <Loading />
        ) : shift.data ? (
          <div className="flex items-center gap-2 text-sm">
            <Badge tone="green">{t().shifts.active}</Badge>
            {t().shifts.myActive}: {shift.data.name} · {fmtTime(shift.data.started_at)}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Alert tone="amber">{t().handover.noShiftWarning}</Alert>
            <Button variant="secondary" icon={<Play className="size-4" />} loading={startShift.isPending} onClick={() => startShift.mutate(undefined)}>
              {t().shifts.start}
            </Button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="font-medium">{t().handover.closingChecklist}</div>
            <div className="text-slate-600">{closingTasks.length ? `${closingDone}/${closingTasks.length}` : t().common.none}</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="font-medium">{t().handover.openTasks}</div>
            <div className={openTasks.length ? 'text-amber-700' : 'text-emerald-600'}>
              {openTasks.length ? openTasks.length : t().handover.allDone}
            </div>
          </div>
        </div>

        <Field label={t().handover.message}>
          <Textarea rows={4} maxLength={3000} placeholder={t().handover.messagePlaceholder} value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t().handover.toUser}>
            <Select value={toUser} onChange={(e) => setToUser(e.target.value)}>
              <option value="">{t().handover.anyone}</option>
              {active.filter((m) => m.user_id !== userId).map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.profiles?.full_name || '—'}</option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox label={t().handover.important} checked={important} onChange={setImportant} />
          </div>
        </div>
        <Button size="lg" className="w-full sm:w-auto" icon={<ArrowRightLeft className="size-5" />} loading={create.isPending} onClick={() => create.mutate()}>
          {t().handover.submit}
        </Button>
      </Card>

      <SectionTitle>{t().handover.history}</SectionTitle>
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState>{t().handover.empty}</EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {all.map((h) => (
              <li key={h.id} className="px-4 py-3">
                <button className="flex w-full flex-wrap items-center gap-2 text-left text-sm" onClick={() => setExpanded(expanded === h.id ? null : h.id)}>
                  <span className="text-xs text-slate-400">{fmtDateTime(h.created_at)}</span>
                  <span className="font-medium">{nameOf(h.from_user_id)}</span>
                  <span className="text-slate-400">→</span>
                  {h.accepted_at ? (
                    <span>
                      {nameOf(h.accepted_by)} <span className="text-xs text-slate-400">({fmtDateTime(h.accepted_at)})</span>
                    </span>
                  ) : (
                    <Badge tone="amber">{t().handover.notAccepted}</Badge>
                  )}
                  {h.important && <Badge tone="red">{t().handover.important}</Badge>}
                </button>
                {expanded === h.id ? <HandoverDetails h={h} /> : h.message && <p className="mt-1 line-clamp-1 text-sm text-slate-500">{h.message}</p>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={!!accepting}
        onClose={() => setAccepting(null)}
        title={t().handover.accept}
        footer={
          <Button loading={accept.isPending} onClick={() => accepting && accept.mutate(accepting)}>
            {t().handover.accept}
          </Button>
        }
      >
        <Field label={t().handover.acceptNote}>
          <Textarea maxLength={1000} value={acceptNote} onChange={(e) => setAcceptNote(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}
