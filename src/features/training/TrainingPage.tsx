import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useUserId } from '@/app/auth';
import { useCurrentLocation, useMembers, usePositions } from '@/app/location';
import { PhotoPicker, StoredPhoto } from '@/components/Photo';
import { Badge, Button, Card, cx, EmptyState, ErrorState, Field, Input, Loading, Modal, PageHeader, Select, Textarea, useConfirm, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { unwrap } from '@/lib/errors';
import { supabase, type Tables } from '@/lib/supabase';

type Module = Tables<'training_modules'> & { training_steps: Tables<'training_steps'>[] };
type StepDraft = { id?: string; title: string; body: string; image_path: string | null };

function useTraining() {
  const { locationId } = useCurrentLocation();
  const userId = useUserId();
  return useQuery({
    queryKey: ['training', locationId, userId],
    enabled: !!locationId,
    queryFn: async () => {
      const [modules, progress] = await Promise.all([
        supabase.from('training_modules').select('*, training_steps(*)').eq('location_id', locationId).order('sort').order('created_at'),
        supabase.from('training_progress').select('step_id').eq('location_id', locationId).eq('user_id', userId),
      ]);
      const mods = unwrap(modules) as Module[];
      mods.forEach((m) => m.training_steps.sort((a, b) => a.sort - b.sort));
      return { modules: mods, done: new Set(unwrap(progress).map((p) => p.step_id)) };
    },
  });
}

function ModuleFormModal({ open, onClose, module }: { open: boolean; onClose: () => void; module: Module | null }) {
  const { locationId } = useCurrentLocation();
  const positions = usePositions().data ?? [];
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [position, setPosition] = useState('');
  const [steps, setSteps] = useState<StepDraft[]>([]);
  useEffect(() => {
    if (!open) return;
    setTitle(module?.title ?? '');
    setDescription(module?.description ?? '');
    setPosition(module?.position_id ?? '');
    setSteps(module?.training_steps.map((s) => ({ id: s.id, title: s.title, body: s.body, image_path: s.image_path })) ?? [{ title: '', body: '', image_path: null }]);
  }, [open, module]);

  const save = useMutation({
    mutationFn: async () => {
      const row = { location_id: locationId, title: title.trim(), description, position_id: position || null };
      const mod = module
        ? unwrap(await supabase.from('training_modules').update(row).eq('id', module.id).select().single())
        : unwrap(await supabase.from('training_modules').insert(row).select().single());
      const keep = steps.filter((s) => s.title.trim());
      const removed = (module?.training_steps ?? []).filter((s) => !keep.some((k) => k.id === s.id)).map((s) => s.id);
      if (removed.length) unwrap(await supabase.from('training_steps').delete().in('id', removed).select());
      for (const [i, s] of keep.entries()) {
        const data = { location_id: locationId, module_id: mod.id, title: s.title.trim(), body: s.body, image_path: s.image_path, sort: i };
        if (s.id) unwrap(await supabase.from('training_steps').update(data).eq('id', s.id).select());
        else unwrap(await supabase.from('training_steps').insert(data).select());
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['training'] });
      onClose();
    },
    onError: toast.error,
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={module ? t().common.edit : t().training.newModule}
      footer={<Button loading={save.isPending} disabled={!title.trim()} onClick={() => save.mutate()}>{t().common.save}</Button>}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t().training.moduleTitle}>
            <Input maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label={t().training.forPosition}>
            <Select value={position} onChange={(e) => setPosition(e.target.value)}>
              <option value="">{t().training.allPositions}</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        </div>
        <Field label={`${t().tasks.description} (${t().common.optional})`}>
          <Textarea rows={2} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="space-y-3">
          <div className="text-sm font-semibold">{t().training.steps}</div>
          {steps.map((s, i) => (
            <Card key={s.id ?? `new-${i}`} className="space-y-2 p-3">
              <div className="flex gap-2">
                <span className="mt-2 text-sm font-semibold text-stone-400">{i + 1}.</span>
                <Input placeholder={t().training.stepTitle} maxLength={150} value={s.title} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <Button variant="ghost" icon={<Trash2 className="size-4" />} aria-label={t().common.delete} onClick={() => setSteps(steps.filter((_, j) => j !== i))} />
              </div>
              <Textarea placeholder={t().training.stepBody} rows={3} maxLength={5000} value={s.body} onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))} />
              <PhotoPicker locationId={locationId} kind="training" value={s.image_path} onChange={(p) => setSteps(steps.map((x, j) => (j === i ? { ...x, image_path: p } : x)))} />
            </Card>
          ))}
          <Button variant="secondary" size="sm" icon={<Plus className="size-4" />} onClick={() => setSteps([...steps, { title: '', body: '', image_path: null }])}>
            {t().training.addStep}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function TrainingPage() {
  const { current, isManager } = useCurrentLocation();
  const userId = useUserId();
  const { nameOf } = useMembers();
  const positions = usePositions().data ?? [];
  const q = useTraining();
  const qc = useQueryClient();
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ module: Module | null } | null>(null);

  const toggle = useMutation({
    mutationFn: async (v: { stepId: string; done: boolean }) => {
      if (v.done) unwrap(await supabase.from('training_progress').delete().eq('step_id', v.stepId).eq('user_id', userId).select());
      else unwrap(await supabase.from('training_progress').insert({ step_id: v.stepId, user_id: userId, location_id: current!.location_id }).select());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training'] }),
    onError: toast.error,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('training_modules').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training'] }),
    onError: toast.error,
  });

  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const { modules, done } = q.data!;
  const visible = isManager ? modules : modules.filter((m) => !m.position_id || m.position_id === current?.position_id);
  const relevantSteps = modules.filter((m) => !m.position_id || m.position_id === current?.position_id).flatMap((m) => m.training_steps);
  const myDone = relevantSteps.filter((s) => done.has(s.id)).length;

  return (
    <div>
      <PageHeader
        title={t().training.title}
        subtitle={
          <>
            {relevantSteps.length > 0 && `${t().training.progress}: ${myDone}/${relevantSteps.length}`}
            {current?.mentor_id && ` · ${t().training.yourMentor}: ${nameOf(current.mentor_id)}`}
          </>
        }
        actions={isManager && <Button icon={<Plus className="size-4" />} onClick={() => setEditing({ module: null })}>{t().training.newModule}</Button>}
      />
      {relevantSteps.length > 0 && (
        <div className="mb-5 h-2 overflow-hidden rounded-full bg-stone-200">
          <div className="h-full bg-brand-600 transition-all" style={{ width: `${(myDone / relevantSteps.length) * 100}%` }} />
        </div>
      )}
      {visible.length === 0 ? (
        <EmptyState>{t().training.empty}</EmptyState>
      ) : (
        <div className="space-y-3">
          {visible.map((m) => {
            const total = m.training_steps.length;
            const d = m.training_steps.filter((s) => done.has(s.id)).length;
            const isOpen = open === m.id;
            return (
              <Card key={m.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(isOpen ? null : m.id)}>
                  <div className={cx('flex size-9 items-center justify-center rounded-full text-sm font-semibold', d === total && total > 0 ? 'bg-emerald-500 text-white' : 'bg-stone-100 text-stone-600')}>
                    {d === total && total > 0 ? <Check className="size-5" /> : `${d}/${total}`}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{m.title}</div>
                    <div className="text-xs text-stone-500">
                      {m.position_id ? positions.find((p) => p.id === m.position_id)?.name : t().training.allPositions}
                    </div>
                  </div>
                  <ChevronDown className={cx('size-5 text-stone-400 transition', isOpen && 'rotate-180')} />
                </button>
                {isOpen && (
                  <div className="space-y-3 border-t border-stone-100 px-4 py-3">
                    {m.description && <p className="text-sm text-stone-600">{m.description}</p>}
                    {m.training_steps.map((s, i) => {
                      const isDone = done.has(s.id);
                      return (
                        <div key={s.id} className={cx('rounded-lg p-3 ring-1', isDone ? 'bg-emerald-50/50 ring-emerald-200' : 'ring-stone-200')}>
                          <div className="flex items-start gap-3">
                            <div className="flex-1">
                              <div className="font-medium">{i + 1}. {s.title}</div>
                              {s.body && <p className="mt-1 whitespace-pre-wrap text-sm text-stone-700">{s.body}</p>}
                              {s.image_path && <div className="mt-2"><StoredPhoto path={s.image_path} /></div>}
                            </div>
                            <Button
                              size="sm"
                              variant={isDone ? 'success' : 'secondary'}
                              icon={<Check className="size-4" />}
                              onClick={() => toggle.mutate({ stepId: s.id, done: isDone })}
                            >
                              {isDone ? t().training.markDone : t().training.markDone}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                    {isManager && (
                      <div className="flex gap-2 pt-1">
                        <Button size="sm" variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing({ module: m })}>{t().common.edit}</Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                          icon={<Trash2 className="size-4" />}
                          onClick={async () => {
                            if (await confirm(m.title, true)) remove.mutate(m.id);
                          }}
                        >
                          {t().common.delete}
                        </Button>
                        {d === total && total > 0 && <Badge tone="green">✓</Badge>}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <ModuleFormModal open={!!editing} onClose={() => setEditing(null)} module={editing?.module ?? null} />
      {confirmDialog}
    </div>
  );
}
