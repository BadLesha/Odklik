import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Pencil, Plus, Share2, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUserId } from '@/app/auth';
import { useCurrentLocation, useMembers, usePositions, type Member, type Role } from '@/app/location';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, SectionTitle, Select, useConfirm, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';

function InviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { locationId, isOwner } = useCurrentLocation();
  const positions = usePositions().data ?? [];
  const qc = useQueryClient();
  const toast = useToast();
  const [role, setRole] = useState<Exclude<Role, 'owner'>>('employee');
  const [position, setPosition] = useState('');
  const [label, setLabel] = useState('');
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setRole('employee');
      setPosition('');
      setLabel('');
      setLink(null);
    }
  }, [open]);
  const m = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.rpc('create_invitation', { p_location: locationId, p_role: role, p_position: position || undefined, p_label: label }),
      ) as unknown as { token: string },
    onSuccess: (res) => {
      setLink(`${window.location.origin}/pozvanka/${res.token}`);
      void qc.invalidateQueries({ queryKey: ['invitations'] });
    },
    onError: toast.error,
  });
  return (
    <Modal open={open} onClose={onClose} title={t().staff.invite}>
      {link ? (
        <div className="space-y-4">
          <Alert tone="green">{t().staff.inviteHint}</Alert>
          <Input readOnly value={link} onFocus={(e) => e.target.select()} />
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Copy className="size-4" />}
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                toast.ok(t().common.copied);
              }}
            >
              {t().common.copy}
            </Button>
            {'share' in navigator && (
              <Button variant="secondary" icon={<Share2 className="size-4" />} onClick={() => navigator.share({ title: t().invite.title, url: link }).catch(() => undefined)}>
                {t().common.share}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label={t().staff.inviteLabel}>
            <Input maxLength={100} value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t().staff.role}>
              <Select value={role} onChange={(e) => setRole(e.target.value as Exclude<Role, 'owner'>)}>
                <option value="employee">{t().roles.employee}</option>
                {isOwner && <option value="manager">{t().roles.manager}</option>}
              </Select>
            </Field>
            <Field label={t().staff.position}>
              <Select value={position} onChange={(e) => setPosition(e.target.value)}>
                <option value="">{t().staff.noPosition}</option>
                {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
            </Field>
          </div>
          <Button className="w-full" icon={<UserPlus className="size-4" />} loading={m.isPending} onClick={() => m.mutate()}>
            {t().common.create}
          </Button>
        </div>
      )}
    </Modal>
  );
}

function EditMemberModal({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const { active } = useMembers();
  const positions = usePositions().data ?? [];
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ role: 'employee' as Role, position: '', mentor: '' });
  useEffect(() => {
    if (member) setF({ role: member.role, position: member.position_id ?? '', mentor: member.mentor_id ?? '' });
  }, [member]);
  const m = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.rpc('update_member', {
          p_membership: member!.id,
          p_role: f.role,
          p_position: (f.position || null) as string,
          p_mentor: (f.mentor || null) as string,
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['members'] });
      void qc.invalidateQueries({ queryKey: ['my-memberships'] });
      onClose();
    },
    onError: toast.error,
  });
  return (
    <Modal
      open={!!member}
      onClose={onClose}
      title={member?.profiles?.full_name ?? ''}
      footer={<Button loading={m.isPending} onClick={() => m.mutate()}>{t().common.save}</Button>}
    >
      <div className="space-y-4">
        <Field label={t().staff.role}>
          <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>
            {(['employee', 'manager', 'owner'] as const).map((r) => <option key={r} value={r}>{t().roles[r]}</option>)}
          </Select>
        </Field>
        <Field label={t().staff.position}>
          <Select value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })}>
            <option value="">{t().staff.noPosition}</option>
            {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label={t().staff.mentor}>
          <Select value={f.mentor} onChange={(e) => setF({ ...f, mentor: e.target.value })}>
            <option value="">{t().staff.noMentor}</option>
            {active.filter((x) => x.user_id !== member?.user_id).map((x) => (
              <option key={x.user_id} value={x.user_id}>{x.profiles?.full_name || '—'}</option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

function useTrainingProgressByUser() {
  const { locationId } = useCurrentLocation();
  return useQuery({
    queryKey: ['training', 'team', locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const [steps, progress] = await Promise.all([
        supabase.from('training_steps').select('id, training_modules(position_id)').eq('location_id', locationId),
        supabase.from('training_progress').select('user_id, step_id').eq('location_id', locationId),
      ]);
      return { steps: unwrap(steps), progress: unwrap(progress) };
    },
  });
}

export function StaffPage() {
  const { locationId, isOwner } = useCurrentLocation();
  const userId = useUserId();
  const membersQ = useMembers();
  const positionsQ = usePositions();
  const training = useTrainingProgressByUser().data;
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [newPosition, setNewPosition] = useState('');

  const invitations = useQuery({
    queryKey: ['invitations', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('invitations')
          .select('*')
          .eq('location_id', locationId)
          .is('accepted_at', null)
          .is('revoked_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false }),
      ),
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.rpc('revoke_invitation', { p_invitation: id })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['invitations'] }),
    onError: toast.error,
  });
  const setActive = useMutation({
    mutationFn: async (v: { id: string; active: boolean }) => unwrap(await supabase.rpc('set_member_active', { p_membership: v.id, p_active: v.active })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] }),
    onError: toast.error,
  });
  const addPosition = useMutation({
    mutationFn: async () => unwrap(await supabase.from('positions').insert({ location_id: locationId, name: newPosition.trim() }).select()),
    onSuccess: () => {
      setNewPosition('');
      void qc.invalidateQueries({ queryKey: ['positions'] });
    },
    onError: toast.error,
  });
  const delPosition = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('positions').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['positions'] }),
    onError: toast.error,
  });

  const progressOf = (m: Member) => {
    if (!training) return null;
    const relevant = training.steps.filter((s) => {
      const pos = (s.training_modules as { position_id: string | null } | null)?.position_id;
      return !pos || pos === m.position_id;
    });
    if (!relevant.length) return null;
    const ids = new Set(relevant.map((s) => s.id));
    const done = training.progress.filter((p) => p.user_id === m.user_id && ids.has(p.step_id)).length;
    return Math.round((done / relevant.length) * 100);
  };

  if (membersQ.isLoading) return <Loading />;
  if (membersQ.error) return <ErrorState error={membersQ.error} onRetry={() => membersQ.refetch()} />;

  return (
    <div>
      <PageHeader title={t().staff.title} actions={<Button icon={<UserPlus className="size-4" />} onClick={() => setInviteOpen(true)}>{t().staff.invite}</Button>} />
      <Card>
        <ul className="divide-y divide-slate-100">
          {membersQ.members.map((m) => {
            const pct = progressOf(m);
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex size-9 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800">
                  {(m.profiles?.full_name || '?').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {m.profiles?.full_name || '—'} {m.user_id === userId && <span className="text-xs text-slate-400">({t().staff.you})</span>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs text-slate-500">
                    <Badge tone={m.role === 'employee' ? 'slate' : 'brand'}>{t().roles[m.role]}</Badge>
                    {m.positions?.name && <Badge>{m.positions.name}</Badge>}
                    {m.mentor_id && <span>{t().staff.mentor}: {membersQ.nameOf(m.mentor_id)}</span>}
                    {pct !== null && <span>· {t().staff.trainingProgress}: {pct} %</span>}
                    {!m.active && <Badge tone="red">{t().staff.inactive}</Badge>}
                  </div>
                </div>
                {isOwner && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} aria-label={t().common.edit} onClick={() => setEditing(m)} />
                    {m.user_id !== userId && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          if (!m.active || (await confirm(`${t().staff.deactivate}: ${m.profiles?.full_name}`, true)))
                            setActive.mutate({ id: m.id, active: !m.active });
                        }}
                      >
                        {m.active ? t().staff.deactivate : t().staff.activate}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <SectionTitle>{t().staff.pendingInvites}</SectionTitle>
      {(invitations.data ?? []).length === 0 ? (
        <EmptyState>{t().common.none}</EmptyState>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {invitations.data!.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="flex-1">
                  {i.label || t().roles[i.role]} · <span className="text-slate-500">{t().staff.expires} {fmtDate(i.expires_at)}</span>
                </span>
                <Button size="sm" variant="ghost" className="text-red-600" onClick={() => revoke.mutate(i.id)}>{t().staff.revoke}</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {isOwner && (
        <>
          <SectionTitle>{t().staff.positions}</SectionTitle>
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {(positionsQ.data ?? []).map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-sm">
                  {p.name}
                  <button
                    className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-red-600"
                    aria-label={t().common.delete}
                    onClick={async () => {
                      if (await confirm(p.name, true)) delPosition.mutate(p.id);
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (newPosition.trim()) addPosition.mutate();
              }}
            >
              <Input placeholder={t().staff.positionName} maxLength={60} value={newPosition} onChange={(e) => setNewPosition(e.target.value)} />
              <Button type="submit" variant="secondary" icon={<Plus className="size-4" />} loading={addPosition.isPending}>
                {t().common.add}
              </Button>
            </form>
          </Card>
        </>
      )}

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <EditMemberModal member={editing} onClose={() => setEditing(null)} />
      {confirmDialog}
    </div>
  );
}
