import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCurrentLocation } from '@/app/location';
import { Logo } from '@/components/Logo';
import { Alert, Button, Card, Field, Input, Select } from '@/components/ui';
import { t } from '@/i18n';
import { errorMessage, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

const KINDS = ['cafe', 'restaurant', 'bakery', 'other'] as const;

export function CreateLocationPage() {
  const { memberships, setLocationId } = useCurrentLocation();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', kind: 'cafe' as (typeof KINDS)[number], opening: '07:00', closing: '19:00' });
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Bratislava';

  const m = useMutation({
    mutationFn: async () =>
      unwrap(
        await supabase.rpc('create_location', {
          p_name: f.name.trim(),
          p_kind: f.kind,
          p_timezone: tz,
          p_opening: f.opening || undefined,
          p_closing: f.closing || undefined,
        }),
      ),
    onSuccess: async (loc) => {
      setLocationId(loc.id);
      await qc.invalidateQueries({ queryKey: ['my-memberships'] });
      nav('/nastavenie-ai', { replace: true });
    },
  });

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-10">
      <Logo className="mb-4 size-12" />
      <Card className="w-full max-w-md p-6">
        <h1 className="text-lg font-semibold">{t().onboarding.title}</h1>
        <p className="mb-5 mt-1 text-sm text-stone-500">{t().onboarding.subtitle}</p>
        {memberships.length === 0 && (
          <div className="mb-4">
            <Alert tone="blue">{t().onboarding.noLocations}</Alert>
          </div>
        )}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <Field label={t().onboarding.name}>
            <Input required minLength={2} maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
          </Field>
          <Field label={t().onboarding.kind}>
            <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as (typeof KINDS)[number] })}>
              {KINDS.map((k) => (
                <option key={k} value={k}>{t().kinds[k]}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t().onboarding.opening}>
              <Input type="time" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} />
            </Field>
            <Field label={t().onboarding.closing}>
              <Input type="time" value={f.closing} onChange={(e) => setF({ ...f, closing: e.target.value })} />
            </Field>
          </div>
          <p className="text-xs text-stone-500">{t().onboarding.timezone}: {tz}</p>
          {m.error && <Alert tone="red">{errorMessage(m.error)}</Alert>}
          <Button type="submit" size="lg" className="w-full" loading={m.isPending}>
            {t().common.create}
          </Button>
        </form>
      </Card>
      <div className="mt-4 flex gap-4 text-sm">
        {memberships.length > 0 && <Link to="/" className="text-brand-700">{t().common.back}</Link>}
        <button className="text-stone-500" onClick={() => supabase.auth.signOut()}>{t().auth.logout}</button>
      </div>
    </div>
  );
}
