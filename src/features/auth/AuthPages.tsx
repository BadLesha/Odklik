import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useAuth } from '@/app/auth';
import { useCurrentLocation } from '@/app/location';
import { Alert, Button, Card, Field, Input, Loading } from '@/components/ui';
import { t } from '@/i18n';
import { errorMessage, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { Logo } from '@/components/Logo';

/** Only allow same-origin relative redirects. */
export function safeNext(v: string | null): string {
  return v && v.startsWith('/') && !v.startsWith('//') ? v : '/';
}

function AuthLayout({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-10">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <Logo className="size-12" />
        <div className="text-2xl font-bold tracking-tight">{t().app.name}</div>
        <div className="text-sm text-stone-500">{t().app.tagline}</div>
      </div>
      <Card className="w-full max-w-sm p-6">
        <h1 className="mb-4 text-lg font-semibold">{title}</h1>
        {children}
      </Card>
      {footer && <div className="mt-4 text-sm text-stone-600">{footer}</div>}
    </div>
  );
}

export function LoginPage() {
  const { session } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    },
  });
  if (session) return <Navigate to={next} replace />;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    m.mutate();
  };
  return (
    <AuthLayout
      title={t().auth.login}
      footer={
        <>
          {t().auth.noAccount}{' '}
          <Link className="font-medium text-brand-700" to={`/registracia?next=${encodeURIComponent(next)}`}>
            {t().auth.signup}
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={submit}>
        <Field label={t().auth.email}>
          <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={t().auth.password}>
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {m.error && <Alert tone="red">{errorMessage(m.error)}</Alert>}
        <Button type="submit" className="w-full" size="lg" loading={m.isPending}>
          {t().auth.login}
        </Button>
        <div className="text-center">
          <Link to="/zabudnute-heslo" className="text-sm text-stone-500 hover:text-stone-700">
            {t().auth.forgot}
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}

export function SignupPage() {
  const { session } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const m = useMutation({
    mutationFn: async () => {
      if (form.password.length < 8) throw new Error('weak_password');
      const { data, error } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: {
          data: { full_name: form.name.trim().slice(0, 100) },
          emailRedirectTo: `${window.location.origin}/login?next=${encodeURIComponent(next)}`,
        },
      });
      if (error) throw error;
      if (!data.session) setNeedsConfirm(true);
    },
  });
  if (session) return <Navigate to={next} replace />;
  return (
    <AuthLayout
      title={t().auth.signup}
      footer={
        <>
          {t().auth.haveAccount}{' '}
          <Link className="font-medium text-brand-700" to={`/login?next=${encodeURIComponent(next)}`}>
            {t().auth.login}
          </Link>
        </>
      }
    >
      {needsConfirm ? (
        <Alert tone="green">{t().auth.checkEmail}</Alert>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <Field label={t().auth.fullName}>
            <Input required maxLength={100} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t().auth.email}>
            <Input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label={t().auth.password} hint={t().auth.passwordHint}>
            <Input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>
          {m.error && <Alert tone="red">{errorMessage(m.error)}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={m.isPending}>
            {t().auth.signup}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/nove-heslo`,
      });
      if (error) throw error;
    },
  });
  return (
    <AuthLayout title={t().auth.forgot} footer={<Link to="/login" className="text-brand-700">{t().auth.login}</Link>}>
      {m.isSuccess ? (
        <Alert tone="green">{t().auth.resetSent}</Alert>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <Field label={t().auth.email}>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {m.error && <Alert tone="red">{errorMessage(m.error)}</Alert>}
          <Button type="submit" className="w-full" loading={m.isPending}>
            {t().auth.sendReset}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: async () => {
      if (password.length < 8) throw new Error('weak_password');
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    },
    onSuccess: () => nav('/', { replace: true }),
  });
  return (
    <AuthLayout title={t().auth.newPassword}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          m.mutate();
        }}
      >
        <Field label={t().auth.newPassword} hint={t().auth.passwordHint}>
          <Input type="password" minLength={8} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {m.error && <Alert tone="red">{errorMessage(m.error)}</Alert>}
        <Button type="submit" className="w-full" loading={m.isPending}>
          {t().auth.setPassword}
        </Button>
      </form>
    </AuthLayout>
  );
}

type InvitePreview = { location_name: string; position_name: string | null; role: 'manager' | 'employee'; valid: boolean } | null;

export function InvitePage() {
  const { token = '' } = useParams();
  const { session, loading } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { setLocationId } = useCurrentLocation();
  const preview = useQuery({
    queryKey: ['invite', token],
    queryFn: async () => unwrap(await supabase.rpc('get_invitation', { p_token: token })) as unknown as InvitePreview,
  });
  const accept = useMutation({
    mutationFn: async () => unwrap(await supabase.rpc('accept_invitation', { p_token: token })) as string,
    onSuccess: async (locationId) => {
      setLocationId(locationId);
      await qc.invalidateQueries({ queryKey: ['my-memberships'] });
      nav('/', { replace: true });
    },
  });
  const next = encodeURIComponent(`/pozvanka/${token}`);

  if (preview.isLoading || loading) return <Loading />;
  const p = preview.data;
  return (
    <AuthLayout title={t().invite.title}>
      {!p || !p.valid ? (
        <Alert tone="red">{t().invite.invalid}</Alert>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg bg-brand-50 p-4">
            <div className="text-lg font-semibold text-brand-800">{p.location_name}</div>
            <div className="text-sm text-brand-800/80">
              {t().invite.joinAs}: {t().roles[p.role]}
              {p.position_name ? ` · ${p.position_name}` : ''}
            </div>
          </div>
          {session ? (
            <>
              {accept.error && <Alert tone="red">{errorMessage(accept.error)}</Alert>}
              <Button className="w-full" size="lg" loading={accept.isPending} icon={<CheckCircle2 className="size-5" />} onClick={() => accept.mutate()}>
                {t().invite.accept}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-stone-600">{t().invite.loginFirst}</p>
              <div className="grid gap-2">
                <Link to={`/registracia?next=${next}`}>
                  <Button className="w-full" size="lg">{t().auth.signup}</Button>
                </Link>
                <Link to={`/login?next=${next}`}>
                  <Button className="w-full" variant="secondary" size="lg">{t().auth.login}</Button>
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </AuthLayout>
  );
}
