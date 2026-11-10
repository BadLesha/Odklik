import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { AlertTriangle, Layers, LayoutTemplate, ListChecks, Plus, Sparkles, Trash2, Users } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { normalizePayload, setupPayloadSchema, type SetupItem, type SetupPayload } from '@shared/setupSchema';
import { useCurrentLocation } from '@/app/location';
import { Alert, Badge, Button, Card, Checkbox, cx, Input, Loading, PageHeader, SectionTitle, Select, Textarea, useConfirm, useToast } from '@/components/ui';
import { fmt, t } from '@/i18n';
import { errorMessage, unwrap } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { templatePayload, type LocationKind } from './templates';

type Proposal = { id: string; source: 'ai' | 'template'; payload: SetupPayload };

async function invokeAi(locationId: string, description: string): Promise<{ id: string; payload: unknown }> {
  const { data, error } = await supabase.functions.invoke('ai-setup', { body: { location_id: locationId, description } });
  if (error) {
    let code = 'ai_failed';
    if (error instanceof FunctionsHttpError) {
      try {
        code = ((await error.context.json()) as { error?: string }).error ?? code;
      } catch {
        /* keep default */
      }
    }
    throw new Error(code);
  }
  return (data as { proposal: { id: string; payload: unknown } }).proposal;
}

// ---------------------------------------------------------------- small editors
function ItemEditor({
  item,
  positions,
  onChange,
  onRemove,
  extra,
}: {
  item: SetupItem;
  positions: string[];
  onChange: (i: SetupItem) => void;
  onRemove: () => void;
  extra?: ReactNode;
}) {
  return (
    <div className="grid gap-2 border-b border-stone-100 py-2 last:border-0 sm:grid-cols-12 sm:items-center">
      <Input className="sm:col-span-5" maxLength={200} value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} aria-label={t().tasks.taskTitle} />
      <Select className="sm:col-span-2" value={item.position ?? ''} onChange={(e) => onChange({ ...item, position: e.target.value || null })} aria-label={t().staff.position}>
        <option value="">{t().common.everyone}</option>
        {positions.map((p) => <option key={p} value={p}>{p}</option>)}
      </Select>
      <Input className="sm:col-span-2" type="time" value={item.due_time ?? ''} onChange={(e) => onChange({ ...item, due_time: e.target.value || null })} aria-label={t().checklists.dueTime} />
      <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
        <button
          type="button"
          className={cx('rounded px-1.5 py-0.5 text-xs font-medium', item.priority === 'high' ? 'bg-red-100 text-red-700' : 'bg-stone-100 text-stone-500')}
          onClick={() => onChange({ ...item, priority: item.priority === 'high' ? 'normal' : 'high' })}
        >
          !
        </button>
        <button
          type="button"
          className={cx('rounded px-1.5 py-0.5 text-xs font-medium', item.requires_photo ? 'bg-sky-100 text-sky-700' : 'bg-stone-100 text-stone-500')}
          onClick={() => onChange({ ...item, requires_photo: !item.requires_photo })}
        >
          📷
        </button>
        <button
          type="button"
          className={cx('rounded px-1.5 py-0.5 text-xs font-medium', item.requires_approval ? 'bg-violet-100 text-violet-700' : 'bg-stone-100 text-stone-500')}
          onClick={() => onChange({ ...item, requires_approval: !item.requires_approval })}
          title={t().tasks.requiresApproval}
        >
          ✓✓
        </button>
        {extra}
        <Button size="sm" variant="ghost" className="ml-auto" icon={<Trash2 className="size-4" />} aria-label={t().common.delete} onClick={onRemove} />
      </div>
    </div>
  );
}

const newItem = (): SetupItem => ({ title: '', description: '', position: null, due_time: null, priority: 'normal', requires_photo: false, requires_approval: false });

function ProposalEditor({ proposal, onApplied, onDiscard }: { proposal: Proposal; onApplied: (r: Record<string, number>) => void; onDiscard: () => void }) {
  const toast = useToast();
  const [p, setP] = useState<SetupPayload>(proposal.payload);
  // hygiene suggestions are excluded by default – the owner must opt in deliberately
  const [includeLogs, setIncludeLogs] = useState<boolean[]>(proposal.payload.log_forms.map(() => false));
  const [error, setError] = useState<string | null>(null);
  const positions = p.positions.map((x) => x.name.trim()).filter(Boolean);

  const apply = useMutation({
    mutationFn: async () => {
      const candidate = { ...p, log_forms: p.log_forms.filter((_, i) => includeLogs[i]) };
      const parsed = setupPayloadSchema.safeParse(candidate);
      if (!parsed.success) throw new Error('invalid_setup');
      return unwrap(await supabase.rpc('apply_setup_proposal', { p_proposal: proposal.id, p_payload: normalizePayload(parsed.data) })) as Record<string, number>;
    },
    onSuccess: onApplied,
    onError: (e) => {
      if (e.message === 'invalid_setup') setError(t().setup.invalid);
      else toast.error(e);
    },
  });

  const setChecklist = (ci: number, patch: Partial<SetupPayload['checklists'][number]>) =>
    setP({ ...p, checklists: p.checklists.map((c, j) => (j === ci ? { ...c, ...patch } : c)) });

  return (
    <div>
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
        <Badge tone={proposal.source === 'ai' ? 'violet' : 'brand'}>{t().setup.source[proposal.source]}</Badge>
        <div className="flex-1 text-sm text-stone-600">{t().setup.reviewHint}</div>
      </Card>

      <SectionTitle actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setP({ ...p, positions: [...p.positions, { name: '', description: '' }] })}>{t().common.add}</Button>}>
        {t().setup.positions}
      </SectionTitle>
      <Card className="flex flex-wrap gap-2 p-3">
        {p.positions.map((pos, i) => (
          <div key={i} className="flex items-center gap-1">
            <Input
              className="h-9 w-40"
              maxLength={60}
              value={pos.name}
              onChange={(e) => {
                const old = pos.name;
                const name = e.target.value;
                // keep references from items in sync with the renamed position
                const ren = <T extends { position: string | null }>(x: T): T => (x.position === old ? { ...x, position: name } : x);
                setP({
                  ...p,
                  positions: p.positions.map((x, j) => (j === i ? { ...x, name } : x)),
                  checklists: p.checklists.map((c) => ({ ...c, items: c.items.map(ren) })),
                  recurring_tasks: p.recurring_tasks.map(ren),
                  trainings: p.trainings.map(ren),
                });
              }}
            />
            <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} aria-label={t().common.delete} onClick={() => setP({ ...p, positions: p.positions.filter((_, j) => j !== i) })} />
          </div>
        ))}
      </Card>

      <SectionTitle actions={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setP({ ...p, checklists: [...p.checklists, { name: '', day_part: 'anytime', items: [newItem()] }] })}>{t().common.add}</Button>}>
        {t().setup.checklists}
      </SectionTitle>
      <div className="space-y-3">
        {p.checklists.map((c, ci) => (
          <Card key={ci} className="p-3">
            <div className="mb-2 flex flex-wrap gap-2">
              <Input className="max-w-xs font-semibold" maxLength={100} value={c.name} onChange={(e) => setChecklist(ci, { name: e.target.value })} />
              <Select className="w-40" value={c.day_part} onChange={(e) => setChecklist(ci, { day_part: e.target.value as SetupPayload['checklists'][number]['day_part'] })}>
                {(['opening', 'during', 'closing', 'anytime'] as const).map((d) => <option key={d} value={d}>{t().dayPart[d]}</option>)}
              </Select>
              <Button size="sm" variant="ghost" className="ml-auto text-red-600" icon={<Trash2 className="size-4" />} onClick={() => setP({ ...p, checklists: p.checklists.filter((_, j) => j !== ci) })}>
                {t().common.delete}
              </Button>
            </div>
            {c.items.map((item, ii) => (
              <ItemEditor
                key={ii}
                item={item}
                positions={positions}
                onChange={(n) => setChecklist(ci, { items: c.items.map((x, j) => (j === ii ? n : x)) })}
                onRemove={() => setChecklist(ci, { items: c.items.filter((_, j) => j !== ii) })}
              />
            ))}
            <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setChecklist(ci, { items: [...c.items, newItem()] })}>
              {t().checklists.addItem}
            </Button>
          </Card>
        ))}
      </div>

      <SectionTitle
        actions={
          <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setP({ ...p, recurring_tasks: [...p.recurring_tasks, { ...newItem(), recurrence: 'weekly', weekdays: [1] }] })}>
            {t().common.add}
          </Button>
        }
      >
        {t().setup.recurring}
      </SectionTitle>
      <Card className="p-3">
        {p.recurring_tasks.length === 0 && <div className="text-sm text-stone-400">{t().common.none}</div>}
        {p.recurring_tasks.map((r, i) => (
          <ItemEditor
            key={i}
            item={r}
            positions={positions}
            onChange={(n) => setP({ ...p, recurring_tasks: p.recurring_tasks.map((x, j) => (j === i ? { ...x, ...n } : x)) })}
            onRemove={() => setP({ ...p, recurring_tasks: p.recurring_tasks.filter((_, j) => j !== i) })}
            extra={
              <Select
                className="h-7 w-20 py-0 text-xs"
                value={r.recurrence === 'daily' ? 0 : r.weekdays[0]}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setP({
                    ...p,
                    recurring_tasks: p.recurring_tasks.map((x, j) =>
                      j === i ? { ...x, recurrence: v === 0 ? 'daily' : 'weekly', weekdays: v === 0 ? [1, 2, 3, 4, 5, 6, 7] : [v] } : x,
                    ),
                  });
                }}
              >
                <option value={0}>{t().checklists.daily}</option>
                {t().weekdaysShort.map((d, k) => <option key={d} value={k + 1}>{d}</option>)}
              </Select>
            }
          />
        ))}
      </Card>

      <SectionTitle>{t().setup.trainings}</SectionTitle>
      <div className="space-y-3">
        {p.trainings.map((tr, i) => (
          <Card key={i} className="p-3">
            <div className="flex gap-2">
              <Input className="font-semibold" maxLength={150} value={tr.title} onChange={(e) => setP({ ...p, trainings: p.trainings.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
              <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} aria-label={t().common.delete} onClick={() => setP({ ...p, trainings: p.trainings.filter((_, j) => j !== i) })} />
            </div>
            <ol className="ml-5 mt-2 list-decimal space-y-1 text-sm text-stone-600">
              {tr.steps.map((s, k) => (
                <li key={k}>
                  <b>{s.title}</b> – {s.body}
                </li>
              ))}
            </ol>
          </Card>
        ))}
      </div>

      {p.log_forms.length > 0 && (
        <>
          <SectionTitle>{t().setup.hygiene}</SectionTitle>
          <Alert tone="amber">
            <div className="flex gap-2">
              <AlertTriangle className="size-5 shrink-0" />
              {t().setup.hygieneWarning}
            </div>
          </Alert>
          <Card className="mt-2 divide-y divide-stone-100">
            {p.log_forms.map((lf, i) => (
              <div key={i} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <Checkbox label={t().setup.include} checked={includeLogs[i]} onChange={(v) => setIncludeLogs(includeLogs.map((x, j) => (j === i ? v : x)))} />
                <div className="flex-1">
                  <div className="font-medium">{lf.name}</div>
                  <div className="text-xs text-stone-500">
                    {lf.fields.map((f) => `${f.label}${f.unit ? ` (${f.unit})` : ''}${f.min !== null || f.max !== null ? ` ${f.min ?? '…'}–${f.max ?? '…'}` : ''}`).join(' · ')}
                  </div>
                </div>
              </div>
            ))}
          </Card>
        </>
      )}

      <div className="sticky bottom-16 z-10 mt-6 flex flex-wrap items-center gap-3 rounded-xl bg-white/95 p-3 shadow-lg ring-1 ring-stone-200 backdrop-blur lg:bottom-4">
        {error && <span className="text-sm text-red-600">{error}</span>}
        <Button variant="ghost" onClick={onDiscard}>{t().setup.discard}</Button>
        <Button size="lg" className="ml-auto" loading={apply.isPending} onClick={() => { setError(null); apply.mutate(); }}>
          {t().setup.apply}
        </Button>
      </div>
    </div>
  );
}

export function SetupPage() {
  const { locationId, location } = useCurrentLocation();
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [description, setDescription] = useState('');
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [aiUnavailable, setAiUnavailable] = useState(false);
  const [result, setResult] = useState<Record<string, number> | null>(null);

  // resume the latest unfinished draft
  const draft = useQuery({
    queryKey: ['setup-draft', locationId],
    enabled: !!locationId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('setup_proposals')
          .select('id, source, payload, input')
          .eq('location_id', locationId)
          .eq('status', 'draft')
          .order('created_at', { ascending: false })
          .limit(1),
      ),
  });
  useEffect(() => {
    const d = draft.data?.[0];
    if (d && !proposal && !result) {
      const parsed = setupPayloadSchema.safeParse(d.payload);
      if (parsed.success) setProposal({ id: d.id, source: d.source as Proposal['source'], payload: parsed.data });
      if (d.input) setDescription(d.input);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.data]);

  const generate = useMutation({
    mutationFn: async () => {
      const res = await invokeAi(locationId, description);
      const parsed = setupPayloadSchema.safeParse(res.payload);
      if (!parsed.success) throw new Error('ai_invalid_output');
      return { id: res.id, source: 'ai' as const, payload: parsed.data };
    },
    onSuccess: setProposal,
    onError: (e) => {
      if (['ai_not_configured', 'ai_failed', 'ai_invalid_output', 'rate_limited'].includes(e.message)) setAiUnavailable(true);
      toast.error(e);
    },
  });

  const fromTemplate = useMutation({
    mutationFn: async () => {
      const payload = setupPayloadSchema.parse(templatePayload((location?.kind ?? 'cafe') as LocationKind));
      const row = unwrap(
        await supabase.from('setup_proposals').insert({ location_id: locationId, source: 'template', payload, input: description }).select('id').single(),
      );
      return { id: row.id, source: 'template' as const, payload };
    },
    onSuccess: setProposal,
    onError: toast.error,
  });

  const discard = async () => {
    if (!proposal || !(await confirm(t().setup.discard, true))) return;
    await supabase.from('setup_proposals').delete().eq('id', proposal.id);
    setProposal(null);
    void qc.invalidateQueries({ queryKey: ['setup-draft'] });
  };

  if (draft.isLoading) return <Loading />;

  return (
    <div>
      <div className={proposal || result ? '' : 'mx-auto max-w-xl'}>
        <PageHeader title={t().setup.pageTitle} subtitle={t().setup.intro} />
      </div>
      {result ? (
        <Card className="space-y-4 p-6 text-center">
          <Sparkles className="mx-auto size-10 text-brand-600" />
          <p className="text-lg font-medium">{fmt(t().setup.applied, result)}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/zamestnanci"><Button>{t().staff.invite}</Button></Link>
            <Link to="/checklisty"><Button variant="secondary">{t().nav.checklists}</Button></Link>
            <Button variant="ghost" onClick={() => setResult(null)}>{t().common.back}</Button>
          </div>
        </Card>
      ) : proposal ? (
        <ProposalEditor
          key={proposal.id}
          proposal={proposal}
          onApplied={(r) => {
            setResult(r);
            setProposal(null);
            void qc.invalidateQueries();
          }}
          onDiscard={discard}
        />
      ) : (
        <Card className="mx-auto max-w-xl space-y-4 p-5">
          <div>
            <div className="mb-1.5 text-sm font-bold text-stone-700">{t().setup.businessDescription}</div>
            <Textarea
              rows={4}
              maxLength={4000}
              className="bg-stone-50 ring-stone-200"
              placeholder={t().setup.placeholder}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <ul className="divide-y divide-stone-100 rounded-xl ring-1 ring-stone-200">
            {(
              [
                [Users, t().setup.modRoles, t().setup.modRolesSub],
                [ListChecks, t().setup.modChecklists, t().setup.modChecklistsSub],
                [Layers, t().setup.modModules, t().setup.modModulesSub],
              ] as const
            ).map(([Icon, title, sub]) => (
              <li key={title} className="flex items-center gap-3 px-3 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{title}</span>
                  <span className="block truncate text-xs text-stone-500">{sub}</span>
                </span>
              </li>
            ))}
          </ul>
          {generate.isPending && <Alert tone="blue">{t().setup.generating}</Alert>}
          {aiUnavailable && <Alert>{t().setup.aiUnavailable}</Alert>}
          {generate.error && !aiUnavailable && <Alert tone="red">{errorMessage(generate.error)}</Alert>}
          <Button
            size="lg"
            className="h-auto min-h-12 w-full py-2.5 text-center leading-snug"
            icon={<Sparkles className="size-5" />}
            loading={generate.isPending}
            disabled={description.trim().length < 10}
            onClick={() => generate.mutate()}
          >
            {fmt(t().setup.activate, { name: location?.name ?? '' })}
          </Button>
          <Button size="lg" variant="ghost" className="w-full" icon={<LayoutTemplate className="size-5" />} loading={fromTemplate.isPending} onClick={() => fromTemplate.mutate()}>
            {t().setup.useTemplate}
          </Button>
        </Card>
      )}
      {confirmDialog}
    </div>
  );
}
