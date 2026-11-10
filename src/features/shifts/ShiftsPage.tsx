import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Plus, Trash2, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUserId } from '@/app/auth';
import { useCurrentLocation, useMembers } from '@/app/location';
import { Badge, Button, Card, Checkbox, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, SectionTitle, Select, useConfirm, useToast, type Tone } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime, localInputToIso } from '@/lib/format';
import { supabase, type Enums, type Tables } from '@/lib/supabase';
import { useMyActiveShift, useStartShift } from '@/features/handover/HandoverPage';

type Shift = Tables<'shifts'> & { shift_members: { user_id: string }[] };
const statusTone: Record<Enums<'shift_status'>, Tone> = { planned: 'slate', active: 'green', closed: 'blue' };

function PlanShiftModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { locationId } = useCurrentLocation();
  const { active } = useMembers();
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: '', starts: '', ends: '', responsible: '', members: [] as string[] });
  useEffect(() => {
    if (open) setF({ name: '', starts: '', ends: '', responsible: '', members: [] });
  }, [open]);
  const m = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.rpc('create_shift', {
          p_location: locationId,
          p_name: f.name,
          p_starts: localInputToIso(f.starts)!,
          p_ends: localInputToIso(f.ends)!,
          p_responsible: (f.responsible || null) as string,
          p_members: f.members,
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shifts'] });
      onClose();
    },
    onError: toast.error,
  });
  const valid = f.starts && f.ends && new Date(f.ends) > new Date(f.starts);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t().shifts.newShift}
      footer={<Button disabled={!valid} loading={m.isPending} onClick={() => m.mutate()}>{t().common.save}</Button>}
    >
      <div className="space-y-4">
        <Field label={t().shifts.name}>
          <Input maxLength={60} placeholder="Ranná" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t().shifts.starts}>
            <Input type="datetime-local" value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} />
          </Field>
          <Field label={t().shifts.ends}>
            <Input type="datetime-local" value={f.ends} onChange={(e) => setF({ ...f, ends: e.target.value })} />
          </Field>
        </div>
        <Field label={t().shifts.responsible}>
          <Select value={f.responsible} onChange={(e) => setF({ ...f, responsible: e.target.value })}>
            <option value="">{t().common.none}</option>
            {active.map((x) => <option key={x.user_id} value={x.user_id}>{x.profiles?.full_name || '—'}</option>)}
          </Select>
        </Field>
        <div>
          <div className="mb-1 text-sm font-medium text-stone-700">{t().shifts.members}</div>
          <div className="grid grid-cols-2 gap-1">
            {active.map((x) => (
              <Checkbox
                key={x.user_id}
                label={x.profiles?.full_name || '—'}
                checked={f.members.includes(x.user_id)}
                onChange={(v) => setF({ ...f, members: v ? [...f.members, x.user_id] : f.members.filter((y) => y !== x.user_id) })}
              />
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function AbsenceModal({ shift, onClose }: { shift: Shift | null; onClose: () => void }) {
  const { nameOf } = useMembers();
  const qc = useQueryClient();
  const toast = useToast();
  const [user, setUser] = useState('');
  const [reason, setReason] = useState('');
  const [offer, setOffer] = useState(true);
  useEffect(() => {
    if (shift) {
      setUser(shift.shift_members[0]?.user_id ?? '');
      setReason('');
      setOffer(true);
    }
  }, [shift]);
  const m = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('report_absence', { p_shift: shift!.id, p_user: user, p_reason: reason, p_offer: offer })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shifts'] });
      void qc.invalidateQueries({ queryKey: ['shift-offers'] });
      onClose();
    },
    onError: toast.error,
  });
  return (
    <Modal
      open={!!shift}
      onClose={onClose}
      title={t().shifts.reportAbsence}
      footer={<Button disabled={!user} loading={m.isPending} onClick={() => m.mutate()}>{t().common.confirm}</Button>}
    >
      <div className="space-y-4">
        <Field label={t().common.employee}>
          <Select value={user} onChange={(e) => setUser(e.target.value)}>
            {shift?.shift_members.map((x) => <option key={x.user_id} value={x.user_id}>{nameOf(x.user_id)}</option>)}
          </Select>
        </Field>
        <Field label={t().shifts.absenceReason}>
          <Input maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Checkbox label={t().shifts.offerShift} checked={offer} onChange={setOffer} />
      </div>
    </Modal>
  );
}

function Offers() {
  const { locationId, isManager } = useCurrentLocation();
  const userId = useUserId();
  const { nameOf } = useMembers();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ['shift-offers', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('shift_offers')
          .select('*, shift_offer_responses(user_id), shifts(name, starts_at, ends_at)')
          .eq('location_id', locationId)
          .eq('status', 'open')
          .order('created_at', { ascending: false }),
      ),
  });
  const done = { onSuccess: () => qc.invalidateQueries({ queryKey: ['shift-offers'] }).then(() => qc.invalidateQueries({ queryKey: ['shifts'] })), onError: toast.error };
  const respond = useMutation({
    mutationFn: async (v: { id: string; interested: boolean }) => unwrap(await supabase.rpc('respond_to_offer', { p_offer: v.id, p_interested: v.interested })),
    ...done,
  });
  const confirmM = useMutation({
    mutationFn: async (v: { id: string; user: string }) => unwrap(await supabase.rpc('confirm_replacement', { p_offer: v.id, p_user: v.user })),
    ...done,
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('cancel_offer', { p_offer: id })),
    ...done,
  });
  const offers = q.data ?? [];
  return (
    <>
      <SectionTitle>{t().shifts.offers}</SectionTitle>
      {q.isLoading ? (
        <Loading />
      ) : offers.length === 0 ? (
        <EmptyState>{t().shifts.noOffers}</EmptyState>
      ) : (
        <div className="space-y-2">
          {offers.map((o) => {
            const mine = o.shift_offer_responses.some((r) => r.user_id === userId);
            return (
              <Card key={o.id} className="p-4">
                <div className="font-medium">
                  {o.shifts?.name || t().shifts.title} · {fmtDateTime(o.shifts?.starts_at)} – {fmtDateTime(o.shifts?.ends_at)}
                </div>
                {o.note && <div className="text-sm text-stone-500">{o.note}</div>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {mine ? (
                    <>
                      <Badge tone="green">{t().shifts.youAreInterested}</Badge>
                      <Button size="sm" variant="ghost" onClick={() => respond.mutate({ id: o.id, interested: false })}>{t().shifts.notInterested}</Button>
                    </>
                  ) : (
                    <Button size="sm" loading={respond.isPending} onClick={() => respond.mutate({ id: o.id, interested: true })}>{t().shifts.interested}</Button>
                  )}
                </div>
                {isManager && (
                  <div className="mt-3 border-t border-stone-100 pt-3">
                    <div className="mb-1 text-xs font-semibold uppercase text-stone-500">{t().shifts.responses}</div>
                    {o.shift_offer_responses.length === 0 ? (
                      <div className="text-sm text-stone-400">{t().common.none}</div>
                    ) : (
                      <ul className="space-y-1">
                        {o.shift_offer_responses.map((r) => (
                          <li key={r.user_id} className="flex items-center justify-between text-sm">
                            {nameOf(r.user_id)}
                            <Button size="sm" variant="success" loading={confirmM.isPending} onClick={() => confirmM.mutate({ id: o.id, user: r.user_id })}>
                              {t().shifts.confirmReplacement}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <Button size="sm" variant="ghost" className="mt-2 text-red-600" onClick={() => cancel.mutate(o.id)}>{t().shifts.cancelOffer}</Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

export function ShiftsPage() {
  const { locationId, isManager } = useCurrentLocation();
  const userId = useUserId();
  const { nameOf } = useMembers();
  const qc = useQueryClient();
  const toast = useToast();
  const myShift = useMyActiveShift();
  const startShift = useStartShift();
  const [planOpen, setPlanOpen] = useState(false);
  const [absence, setAbsence] = useState<Shift | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  const q = useQuery({
    queryKey: ['shifts', locationId, 'list'],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('shifts')
          .select('*, shift_members(user_id)')
          .eq('location_id', locationId)
          .gte('ends_at', new Date(Date.now() - 7 * 86400_000).toISOString())
          .order('starts_at', { ascending: false })
          .limit(100),
      ) as Shift[],
  });
  const del = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('delete_shift', { p_shift: id })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shifts'] }),
    onError: toast.error,
  });

  const shifts = q.data ?? [];
  const upcoming = shifts.filter((s) => s.status !== 'closed').sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const recent = shifts.filter((s) => s.status === 'closed');

  const row = (s: Shift) => {
    const iAmIn = s.responsible_id === userId || s.shift_members.some((m) => m.user_id === userId);
    return (
      <Card key={s.id} className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{s.name || t().shifts.title}</span>
          <Badge tone={statusTone[s.status]}>{t().shifts[s.status]}</Badge>
          <span className="text-sm text-stone-500">
            {fmtDateTime(s.started_at ?? s.starts_at)} – {fmtDateTime(s.ended_at ?? s.ends_at)}
          </span>
        </div>
        <div className="mt-1 text-sm text-stone-600">
          {t().shifts.responsible}: {nameOf(s.responsible_id)}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {s.shift_members.map((m) => <Badge key={m.user_id} tone="brand">{nameOf(m.user_id)}</Badge>)}
        </div>
        {s.status !== 'closed' && (
          <div className="mt-3 flex flex-wrap gap-2">
            {s.status === 'planned' && (iAmIn || isManager) && (
              <Button size="sm" icon={<Play className="size-4" />} loading={startShift.isPending} onClick={() => startShift.mutate(s.id)}>
                {t().shifts.start}
              </Button>
            )}
            {isManager && s.shift_members.length > 0 && (
              <Button size="sm" variant="secondary" icon={<UserX className="size-4" />} onClick={() => setAbsence(s)}>
                {t().shifts.reportAbsence}
              </Button>
            )}
            {isManager && s.status === 'planned' && (
              <Button
                size="sm"
                variant="ghost"
                className="text-red-600"
                icon={<Trash2 className="size-4" />}
                onClick={async () => {
                  if (await confirm(t().shifts.deleteShift, true)) del.mutate(s.id);
                }}
              >
                {t().shifts.deleteShift}
              </Button>
            )}
          </div>
        )}
      </Card>
    );
  };

  return (
    <div>
      <PageHeader
        title={t().shifts.title}
        actions={
          <>
            {!myShift.data && (
              <Button icon={<Play className="size-4" />} loading={startShift.isPending} onClick={() => startShift.mutate(undefined)}>
                {t().shifts.start}
              </Button>
            )}
            {isManager && (
              <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setPlanOpen(true)}>
                {t().shifts.newShift}
              </Button>
            )}
          </>
        }
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <SectionTitle>{t().shifts.upcoming}</SectionTitle>
          {upcoming.length ? <div className="space-y-2">{upcoming.map(row)}</div> : <EmptyState>{t().shifts.noShifts}</EmptyState>}
          <Offers />
          {recent.length > 0 && (
            <>
              <SectionTitle>{t().shifts.recent}</SectionTitle>
              <div className="space-y-2">{recent.map(row)}</div>
            </>
          )}
        </>
      )}
      <PlanShiftModal open={planOpen} onClose={() => setPlanOpen(false)} />
      <AbsenceModal shift={absence} onClose={() => setAbsence(null)} />
      {confirmDialog}
    </div>
  );
}
