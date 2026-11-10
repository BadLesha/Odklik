import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { logFieldSchema, type LogField } from '@shared/setupSchema';
import { useCurrentLocation, useMembers } from '@/app/location';
import { Alert, Badge, Button, Card, Checkbox, cx, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, SectionTitle, Select, Textarea, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { downloadCsv, toCsv } from '@/lib/csv';
import { unwrap } from '@/lib/errors';
import { fmtDate, fmtTime, newRequestId } from '@/lib/format';
import { supabase, type Tables } from '@/lib/supabase';

type Form = Tables<'log_forms'>;
const fieldsOf = (f: Form): LogField[] => (Array.isArray(f.fields) ? (f.fields as unknown as LogField[]) : []);

function slugKey(label: string, used: Set<string>) {
  let base = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  if (!/^[a-z]/.test(base)) base = `pole_${base}`;
  let key = base;
  for (let i = 2; used.has(key); i++) key = `${base}_${i}`;
  used.add(key);
  return key;
}

function FormBuilderModal({ open, onClose, form }: { open: boolean; onClose: () => void; form: Form | null }) {
  const { locationId } = useCurrentLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<LogField[]>([]);
  useEffect(() => {
    if (!open) return;
    setName(form?.name ?? '');
    setDescription(form?.description ?? '');
    setFields(form ? fieldsOf(form) : [{ key: 'hodnota', label: 'Hodnota', type: 'number', unit: '°C', min: null, max: null, required: true }]);
  }, [open, form]);

  const save = useMutation({
    mutationFn: async () => {
      const used = new Set<string>();
      const clean = fields
        .filter((f) => f.label.trim())
        .map((f) => logFieldSchema.parse({ ...f, key: form && f.key ? (used.add(f.key), f.key) : slugKey(f.label, used) }));
      if (!clean.length) throw new Error('required');
      const row = { location_id: locationId, name: name.trim(), description, fields: clean };
      if (form) unwrap(await supabase.from('log_forms').update(row).eq('id', form.id).select());
      else unwrap(await supabase.from('log_forms').insert(row).select());
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['log-forms'] });
      onClose();
    },
    onError: toast.error,
  });
  const upd = (i: number, patch: Partial<LogField>) => setFields(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={form ? t().common.edit : t().logs.newForm}
      footer={<Button loading={save.isPending} disabled={!name.trim()} onClick={() => save.mutate()}>{t().common.save}</Button>}
    >
      <div className="space-y-4">
        <Alert>{t().logs.disclaimer}</Alert>
        <Field label={t().logs.formName}>
          <Input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={`${t().tasks.description} (${t().common.optional})`}>
          <Textarea rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="space-y-2">
          <div className="text-sm font-semibold">{t().logs.fields}</div>
          {fields.map((f, i) => (
            <Card key={i} className="grid gap-2 p-3 sm:grid-cols-12">
              <Input className="sm:col-span-4" placeholder={t().logs.fieldLabel} maxLength={80} value={f.label} onChange={(e) => upd(i, { label: e.target.value })} />
              <Select className="sm:col-span-2" value={f.type} onChange={(e) => upd(i, { type: e.target.value as LogField['type'] })}>
                {(['number', 'text', 'boolean'] as const).map((x) => <option key={x} value={x}>{t().logs.types[x]}</option>)}
              </Select>
              {f.type === 'number' ? (
                <>
                  <Input className="sm:col-span-2" placeholder={t().logs.unit} maxLength={10} value={f.unit ?? ''} onChange={(e) => upd(i, { unit: e.target.value || null })} />
                  <Input className="sm:col-span-1" type="number" step="any" placeholder={t().logs.min} value={f.min ?? ''} onChange={(e) => upd(i, { min: e.target.value === '' ? null : Number(e.target.value) })} />
                  <Input className="sm:col-span-1" type="number" step="any" placeholder={t().logs.max} value={f.max ?? ''} onChange={(e) => upd(i, { max: e.target.value === '' ? null : Number(e.target.value) })} />
                </>
              ) : (
                <div className="sm:col-span-4" />
              )}
              <div className="flex items-center justify-between gap-2 sm:col-span-2">
                <Checkbox label={t().logs.required} checked={f.required} onChange={(v) => upd(i, { required: v })} />
                <Button variant="ghost" size="sm" icon={<Trash2 className="size-4" />} aria-label={t().common.delete} onClick={() => setFields(fields.filter((_, j) => j !== i))} />
              </div>
            </Card>
          ))}
          <Button
            variant="secondary"
            size="sm"
            icon={<Plus className="size-4" />}
            disabled={fields.length >= 20}
            onClick={() => setFields([...fields, { key: '', label: '', type: 'text', unit: null, min: null, max: null, required: false }])}
          >
            {t().logs.addField}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function EntryForm({ form }: { form: Form }) {
  const qc = useQueryClient();
  const toast = useToast();
  const fields = fieldsOf(form);
  const blank = () => Object.fromEntries(fields.map((f) => [f.key, f.type === 'boolean' ? false : ''])) as Record<string, string | boolean>;
  const [values, setValues] = useState(blank);
  const [comment, setComment] = useState('');
  const [requestId, setRequestId] = useState(newRequestId);
  useEffect(() => {
    setValues(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.id]);
  const m = useMutation({
    mutationFn: async () =>
      unwrap(await supabase.rpc('add_log_entry', { p_form: form.id, p_values: values, p_comment: comment, p_client_request_id: requestId })),
    onSuccess: (e) => {
      toast.ok(e.out_of_range ? `${t().logs.saved} ${t().logs.outOfRange}!` : t().logs.saved);
      setValues(blank());
      setComment('');
      setRequestId(newRequestId());
      void qc.invalidateQueries({ queryKey: ['log-entries'] });
    },
    onError: toast.error,
  });
  return (
    <Card className="space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <Field key={f.key} label={`${f.label}${f.unit ? ` (${f.unit})` : ''}${f.required ? ' *' : ''}`} hint={f.type === 'number' && (f.min !== null || f.max !== null) ? `${f.min ?? '…'} – ${f.max ?? '…'}` : undefined}>
            {f.type === 'boolean' ? (
              <Checkbox label={t().common.yes} checked={values[f.key] === true} onChange={(v) => setValues({ ...values, [f.key]: v })} />
            ) : (
              <Input
                type={f.type === 'number' ? 'number' : 'text'}
                inputMode={f.type === 'number' ? 'decimal' : undefined}
                step="any"
                value={String(values[f.key] ?? '')}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
              />
            )}
          </Field>
        ))}
      </div>
      <Field label={`${t().logs.comment} (${t().common.optional})`}>
        <Input maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
      </Field>
      <Button size="lg" loading={m.isPending} onClick={() => m.mutate()}>{t().logs.record}</Button>
    </Card>
  );
}

function Entries({ form }: { form: Form }) {
  const { location } = useCurrentLocation();
  const { nameOf } = useMembers();
  const fields = fieldsOf(form);
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const q = useQuery({
    queryKey: ['log-entries', form.id, from, to],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('log_entries')
          .select('*')
          .eq('form_id', form.id)
          .gte('recorded_at', new Date(`${from}T00:00:00`).toISOString())
          .lte('recorded_at', new Date(`${to}T23:59:59`).toISOString())
          .order('recorded_at', { ascending: false })
          .limit(1000),
      ),
  });
  const rows = q.data ?? [];
  const fmtVal = (v: unknown) => (v === true ? t().common.yes : v === false ? t().common.no : v === undefined || v === null ? '' : String(v));
  const exportCsv = () => {
    const header = [t().common.date, t().common.time, t().common.employee, ...fields.map((f) => (f.unit ? `${f.label} (${f.unit})` : f.label)), t().logs.comment, t().logs.outOfRange];
    const data = rows.map((r) => {
      const v = r.values as Record<string, unknown>;
      return [fmtDate(r.recorded_at), fmtTime(r.recorded_at), nameOf(r.recorded_by), ...fields.map((f) => fmtVal(v[f.key])), r.comment, r.out_of_range ? t().common.yes : ''];
    });
    downloadCsv(`${location?.name ?? 'odklik'}-${form.name}-${from}_${to}.csv`.replace(/[^\p{L}\p{N}._-]+/gu, '_'), toCsv([header, ...data]));
  };
  return (
    <>
      <SectionTitle
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" className="h-8 w-36" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" className="h-8 w-36" value={to} onChange={(e) => setTo(e.target.value)} />
            <Button size="sm" variant="secondary" icon={<Download className="size-4" />} disabled={!rows.length} onClick={exportCsv}>
              {t().common.exportCsv}
            </Button>
          </div>
        }
      >
        {t().logs.entries}
      </SectionTitle>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState>{t().logs.noEntries}</EmptyState>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-3 py-2">{t().common.date}</th>
                <th className="px-3 py-2">{t().common.employee}</th>
                {fields.map((f) => <th key={f.key} className="px-3 py-2">{f.label}</th>)}
                <th className="px-3 py-2">{t().logs.comment}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((r) => {
                const v = r.values as Record<string, unknown>;
                return (
                  <tr key={r.id} className={cx(r.out_of_range && 'bg-red-50')}>
                    <td className="whitespace-nowrap px-3 py-2">{fmtDate(r.recorded_at)} {fmtTime(r.recorded_at)}</td>
                    <td className="px-3 py-2">{nameOf(r.recorded_by)}</td>
                    {fields.map((f) => (
                      <td key={f.key} className="px-3 py-2 tabular-nums">
                        {fmtVal(v[f.key])} {f.unit && v[f.key] !== undefined ? f.unit : ''}
                      </td>
                    ))}
                    <td className="px-3 py-2">
                      {r.comment} {r.out_of_range && <Badge tone="red">{t().logs.outOfRange}</Badge>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}

export function LogsPage() {
  const { locationId, isManager, isOwner } = useCurrentLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [builder, setBuilder] = useState<{ form: Form | null } | null>(null);
  const q = useQuery({
    queryKey: ['log-forms', locationId],
    enabled: !!locationId,
    queryFn: async () => unwrap(await supabase.from('log_forms').select('*').eq('location_id', locationId).order('created_at')),
  });
  const forms = useMemo(() => (q.data ?? []).filter((f) => f.active || isManager), [q.data, isManager]);
  const selected = forms.find((f) => f.id === params.get('form')) ?? forms[0] ?? null;

  const patch = useMutation({
    mutationFn: async (v: { id: string; patch: Partial<Pick<Form, 'verified' | 'active'>> }) =>
      unwrap(await supabase.from('log_forms').update(v.patch).eq('id', v.id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['log-forms'] }),
    onError: toast.error,
  });

  return (
    <div>
      <PageHeader
        title={t().logs.title}
        actions={isManager && <Button icon={<Plus className="size-4" />} onClick={() => setBuilder({ form: null })}>{t().logs.newForm}</Button>}
      />
      <div className="mb-4">
        <Alert>{t().logs.disclaimer}</Alert>
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : forms.length === 0 ? (
        <EmptyState>{t().logs.empty}</EmptyState>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {forms.map((f) => (
              <button
                key={f.id}
                className={cx(
                  'rounded-full px-3 py-1.5 text-sm font-medium ring-1',
                  selected?.id === f.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300',
                  !f.active && 'opacity-50',
                )}
                onClick={() => setParams({ form: f.id })}
              >
                {f.name}
              </button>
            ))}
          </div>
          {selected && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {selected.verified ? (
                  <Badge tone="green"><ShieldCheck className="size-3" /> {t().logs.verified}</Badge>
                ) : (
                  <Badge tone="amber">{t().logs.notVerified}</Badge>
                )}
                {selected.description && <span className="text-sm text-stone-500">{selected.description}</span>}
                {isManager && (
                  <div className="ml-auto flex gap-1">
                    {isOwner && !selected.verified && (
                      <Button size="sm" variant="secondary" icon={<ShieldCheck className="size-4" />} onClick={() => patch.mutate({ id: selected.id, patch: { verified: true } })}>
                        {t().logs.verify}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} onClick={() => setBuilder({ form: selected })}>{t().common.edit}</Button>
                    <Button size="sm" variant="ghost" onClick={() => patch.mutate({ id: selected.id, patch: { active: !selected.active } })}>
                      {selected.active ? t().checklists.deactivate : t().checklists.activate}
                    </Button>
                  </div>
                )}
              </div>
              {selected.active && <EntryForm form={selected} />}
              <Entries form={selected} />
            </>
          )}
        </>
      )}
      <FormBuilderModal open={!!builder} onClose={() => setBuilder(null)} form={builder?.form ?? null} />
    </div>
  );
}
