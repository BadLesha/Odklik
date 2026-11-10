import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useUserId } from '@/app/auth';
import { useCurrentLocation, useMembers } from '@/app/location';
import { Alert, Button, Card, Field, Input, Modal, PageHeader, SectionTitle, Select, useConfirm, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { fmtDateTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';

const KINDS = ['cafe', 'restaurant', 'bakery', 'other'] as const;

function ProfileCard() {
  const userId = useUserId();
  const qc = useQueryClient();
  const toast = useToast();
  const profile = useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => unwrap(await supabase.from('profiles').select('*').eq('id', userId).single()),
  });
  const [name, setName] = useState('');
  useEffect(() => setName(profile.data?.full_name ?? ''), [profile.data]);
  const save = useMutation({
    mutationFn: async () => unwrap(await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', userId).select()),
    onSuccess: () => {
      toast.ok(t().common.saved);
      void qc.invalidateQueries({ queryKey: ['members'] });
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: toast.error,
  });
  return (
    <Card className="space-y-3 p-4">
      <Field label={t().auth.fullName}>
        <Input maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t().settings.language}>
        <Select value="sk" disabled>
          <option value="sk">Slovenčina</option>
        </Select>
      </Field>
      <Button loading={save.isPending} disabled={!name.trim()} onClick={() => save.mutate()}>{t().common.save}</Button>
    </Card>
  );
}

function LocationCard() {
  const { location, isOwner, refetch } = useCurrentLocation();
  const toast = useToast();
  const [f, setF] = useState({ name: '', kind: 'cafe', opening: '', closing: '' });
  useEffect(() => {
    if (location) setF({ name: location.name, kind: location.kind, opening: location.opening_time?.slice(0, 5) ?? '', closing: location.closing_time?.slice(0, 5) ?? '' });
  }, [location]);
  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase
          .from('locations')
          .update({ name: f.name.trim(), kind: f.kind, opening_time: f.opening || null, closing_time: f.closing || null })
          .eq('id', location!.id)
          .select(),
      ),
    onSuccess: () => {
      toast.ok(t().common.saved);
      refetch();
    },
    onError: toast.error,
  });
  if (!location) return null;
  return (
    <Card className="space-y-3 p-4">
      <Field label={t().onboarding.name}>
        <Input disabled={!isOwner} maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t().onboarding.kind}>
          <Select disabled={!isOwner} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            {KINDS.map((k) => <option key={k} value={k}>{t().kinds[k]}</option>)}
          </Select>
        </Field>
        <Field label={t().onboarding.opening}>
          <Input disabled={!isOwner} type="time" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} />
        </Field>
        <Field label={t().onboarding.closing}>
          <Input disabled={!isOwner} type="time" value={f.closing} onChange={(e) => setF({ ...f, closing: e.target.value })} />
        </Field>
      </div>
      <div className="text-xs text-stone-500">{t().onboarding.timezone}: {location.timezone}</div>
      {isOwner && <Button loading={save.isPending} onClick={() => save.mutate()}>{t().common.save}</Button>}
    </Card>
  );
}

function AuditLog() {
  const { locationId } = useCurrentLocation();
  const { nameOf } = useMembers();
  const q = useQuery({
    queryKey: ['audit', locationId],
    queryFn: async () =>
      unwrap(await supabase.from('audit_log').select('*').eq('location_id', locationId).order('created_at', { ascending: false }).limit(100)),
  });
  return (
    <Card className="max-h-96 overflow-y-auto">
      <ul className="divide-y divide-stone-100 text-sm">
        {(q.data ?? []).map((a) => (
          <li key={a.id} className="flex flex-wrap gap-2 px-4 py-2">
            <span className="text-xs text-stone-400">{fmtDateTime(a.created_at)}</span>
            <span className="font-medium">{nameOf(a.actor_id)}</span>
            <code className="text-xs text-stone-600">{a.action}</code>
          </li>
        ))}
        {q.data?.length === 0 && <li className="px-4 py-3 text-stone-400">{t().common.none}</li>}
      </ul>
    </Card>
  );
}

export function SettingsPage() {
  const { location, locationId, isOwner, isManager, setLocationId, memberships } = useCurrentLocation();
  const qc = useQueryClient();
  const nav = useNavigate();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [deleteLocOpen, setDeleteLocOpen] = useState(false);
  const [confirmName, setConfirmName] = useState('');

  const afterLocationGone = async () => {
    const next = memberships.find((m) => m.location_id !== locationId);
    if (next) setLocationId(next.location_id);
    await qc.invalidateQueries({ queryKey: ['my-memberships'] });
    nav('/', { replace: true });
  };
  const leave = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('leave_location', { p_location: locationId })),
    onSuccess: afterLocationGone,
    onError: toast.error,
  });
  const deleteLocation = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('delete_location', { p_location: locationId, p_confirm_name: confirmName })),
    onSuccess: async () => {
      setDeleteLocOpen(false);
      await afterLocationGone();
    },
    onError: toast.error,
  });
  const deleteAccount = useMutation({
    mutationFn: async () => {
      unwrap(await supabase.rpc('delete_my_account'));
      await supabase.auth.signOut();
    },
    onError: toast.error,
  });

  return (
    <div className="max-w-2xl">
      <PageHeader title={t().settings.title} />
      <SectionTitle>{t().settings.profile}</SectionTitle>
      <ProfileCard />

      <SectionTitle actions={<Link to="/nova-prevadzka"><Button size="sm" variant="ghost" icon={<Plus className="size-4" />}>{t().location.add}</Button></Link>}>
        {t().settings.location}
      </SectionTitle>
      <LocationCard />

      {isManager && (
        <>
          <SectionTitle>{t().settings.audit}</SectionTitle>
          <AuditLog />
        </>
      )}

      <SectionTitle>{t().settings.installApp}</SectionTitle>
      <Card className="p-4 text-sm text-stone-600">{t().settings.installHint}</Card>

      <SectionTitle>{t().settings.account}</SectionTitle>
      <Card className="space-y-4 p-4">
        <Button variant="secondary" icon={<LogOut className="size-4" />} onClick={() => supabase.auth.signOut()}>
          {t().auth.logout}
        </Button>
        <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-4">
          <Button
            variant="secondary"
            onClick={async () => {
              if (await confirm(`${t().settings.leaveLocation}: ${location?.name}`, true)) leave.mutate();
            }}
          >
            {t().settings.leaveLocation}
          </Button>
          {isOwner && (
            <Button variant="danger" onClick={() => { setConfirmName(''); setDeleteLocOpen(true); }}>
              {t().settings.deleteLocation}
            </Button>
          )}
        </div>
        <div className="border-t border-stone-100 pt-4">
          <p className="mb-2 text-sm text-stone-500">{t().settings.deleteAccountHint}</p>
          <Button
            variant="danger"
            loading={deleteAccount.isPending}
            onClick={async () => {
              if (await confirm(t().settings.deleteAccountHint, true)) deleteAccount.mutate();
            }}
          >
            {t().settings.deleteAccount}
          </Button>
        </div>
      </Card>

      <Modal
        open={deleteLocOpen}
        onClose={() => setDeleteLocOpen(false)}
        title={t().settings.deleteLocation}
        footer={
          <Button variant="danger" disabled={confirmName !== location?.name} loading={deleteLocation.isPending} onClick={() => deleteLocation.mutate()}>
            {t().common.delete}
          </Button>
        }
      >
        <div className="space-y-3">
          <Alert tone="red">{t().settings.deleteLocationHint}</Alert>
          <Input value={confirmName} placeholder={location?.name} onChange={(e) => setConfirmName(e.target.value)} />
        </div>
      </Modal>
      {confirmDialog}
    </div>
  );
}
