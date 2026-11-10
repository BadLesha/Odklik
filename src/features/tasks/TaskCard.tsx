import { Camera, Check, CheckCircle2, ShieldCheck, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useCurrentLocation, useMembers } from '@/app/location';
import { PhotoPicker } from '@/components/Photo';
import { Badge, Button, cx, Field, Modal, Textarea, useToast } from '@/components/ui';
import { t } from '@/i18n';
import { fmtTime } from '@/lib/format';
import { displayStatus, statusTone, useTaskActions, type Task } from './api';

export function StatusBadge({ task }: { task: Task }) {
  const s = displayStatus(task);
  return <Badge tone={statusTone[s]}>{t().status[s]}</Badge>;
}

/**
 * One task card (layout from the team's mobile design).
 * Employees complete it with "Splnené" (or take a photo first); "Zádrheľ" reports a snag;
 * managers approve/return tasks that await approval.
 */
export function TaskCard({
  task,
  canWork,
  onOpen,
  context,
  onProblem,
}: {
  task: Task;
  canWork: boolean;
  onOpen: () => void;
  /** small overline text, e.g. checklist or position name */
  context?: string | null;
  onProblem?: (task: Task) => void;
}) {
  const { isManager, locationId } = useCurrentLocation();
  const { nameOf } = useMembers();
  const { complete, review } = useTaskActions();
  const toast = useToast();
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState('');

  const status = displayStatus(task);
  const done = task.status === 'done';
  const awaiting = task.status === 'awaiting_approval';
  const canComplete = canWork && (task.status === 'pending' || task.status === 'in_progress');

  const doComplete = (photoPath?: string) =>
    complete.mutate(
      { id: task.id, photoPath, note: note || undefined },
      {
        onSuccess: () => {
          setPhotoOpen(false);
          setPhoto(null);
          setNote('');
        },
        onError: toast.error,
      },
    );

  const modals = (
    <>
      <Modal
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        title={task.title}
        footer={
          <Button disabled={!photo} loading={complete.isPending} icon={<Check className="size-4" />} onClick={() => photo && doComplete(photo)}>
            {t().tasks.complete}
          </Button>
        }
      >
        <div className="space-y-4">
          <PhotoPicker locationId={locationId} kind="tasks" value={photo} onChange={setPhoto} label={t().tasks.takePhoto} />
          <Field label={`${t().common.note} (${t().common.optional})`}>
            <Textarea value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={t().tasks.reject}
        footer={
          <Button
            variant="danger"
            disabled={!rejectNote.trim()}
            loading={review.isPending}
            onClick={() =>
              review.mutate({ id: task.id, approve: false, note: rejectNote }, { onSuccess: () => setRejectOpen(false), onError: toast.error })
            }
          >
            {t().tasks.reject}
          </Button>
        }
      >
        <Field label={t().tasks.rejectReason}>
          <Textarea value={rejectNote} maxLength={1000} onChange={(e) => setRejectNote(e.target.value)} autoFocus />
        </Field>
      </Modal>
    </>
  );

  // ---- finished: compact row
  if (done) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-white/70 px-4 py-3 ring-1 ring-stone-200/70">
        <CheckCircle2 className="size-5 shrink-0 text-stone-400" />
        <button className="min-w-0 flex-1 text-left" onClick={onOpen}>
          <div className="truncate text-[15px] font-semibold text-stone-500 line-through decoration-stone-400">{task.title}</div>
          <div className="text-xs text-stone-400">
            {t().tasks.doneAt} {fmtTime(task.completed_at)} · {nameOf(task.completed_by)}
          </div>
        </button>
        {task.approved_by && <span className="text-xs font-semibold text-emerald-600">{t().tasks.verified}</span>}
        {modals}
      </div>
    );
  }

  const overline = [
    task.priority === 'high' ? t().tasks.highPriority : null,
    context,
    task.due_at ? `${t().tasks.until} ${fmtTime(task.due_at)}` : null,
  ].filter(Boolean);

  return (
    <div className={cx('rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(41,37,36,0.06)] ring-1 ring-stone-200/80', status === 'overdue' && 'ring-2 ring-brand-200')}>
      {overline.length > 0 && (
        <div className="mb-1 flex flex-wrap items-center gap-1 text-[11px] font-bold uppercase tracking-wide">
          {overline.map((o, i) => (
            <span key={i} className={cx(i === 0 && task.priority === 'high' ? 'text-brand-700' : 'text-stone-400')}>
              {i > 0 && <span className="mr-1 text-stone-300">•</span>}
              {o}
            </span>
          ))}
          {status === 'overdue' && <span className="ml-1 rounded-full bg-brand-50 px-2 py-0.5 text-brand-700">{t().status.overdue}</span>}
        </div>
      )}
      <button className="block w-full text-left" onClick={onOpen}>
        <div className="text-base font-bold leading-snug text-stone-900">{task.title}</div>
        {task.description && <div className="mt-0.5 line-clamp-1 text-sm text-stone-500">{task.description}</div>}
      </button>

      {(awaiting || task.rejection_note || task.status === 'in_progress') && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {awaiting && (
            <Badge tone="violet">
              <ShieldCheck className="size-3" /> {t().status.awaiting_approval} · {nameOf(task.completed_by)}
            </Badge>
          )}
          {task.rejection_note && task.status === 'in_progress' && <Badge tone="amber">{t().tasks.rejectedNote}: {task.rejection_note}</Badge>}
        </div>
      )}

      <div className="mt-3 flex items-center justify-end gap-2">
        {canComplete && onProblem && (
          <button className="px-2 py-1.5 text-sm font-semibold text-stone-500 hover:text-stone-800" onClick={() => onProblem(task)}>
            {t().tasks.problem}
          </button>
        )}
        {canComplete &&
          (task.requires_photo ? (
            <Button size="sm" variant="secondary" className="rounded-full" icon={<Camera className="size-4" />} onClick={() => setPhotoOpen(true)}>
              {t().tasks.takePhoto}
            </Button>
          ) : (
            <Button size="sm" className="rounded-full px-4" loading={complete.isPending} icon={<Check className="size-4" />} onClick={() => doComplete()}>
              {t().tasks.complete}
            </Button>
          ))}
        {isManager && awaiting && (
          <>
            <Button size="sm" variant="secondary" className="rounded-full" icon={<Undo2 className="size-4" />} onClick={() => setRejectOpen(true)}>
              {t().tasks.reject}
            </Button>
            <Button
              size="sm"
              variant="success"
              className="rounded-full px-4"
              loading={review.isPending}
              icon={<Check className="size-4" />}
              onClick={() => review.mutate({ id: task.id, approve: true }, { onError: toast.error })}
            >
              {t().tasks.approve}
            </Button>
          </>
        )}
      </div>
      {modals}
    </div>
  );
}
