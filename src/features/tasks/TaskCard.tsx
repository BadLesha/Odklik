import { Camera, Check, Clock, ShieldCheck, Undo2 } from 'lucide-react';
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
 * One task row. Employees complete it with one tap (or photo first if required);
 * managers see approve/reject when the task awaits approval.
 */
export function TaskCard({ task, canWork, onOpen }: { task: Task; canWork: boolean; onOpen: () => void }) {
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

  return (
    <div
      className={cx(
        'flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 transition',
        done && 'opacity-60',
        status === 'overdue' && 'ring-red-200',
      )}
    >
      {canComplete ? (
        <button
          aria-label={t().tasks.complete}
          disabled={complete.isPending}
          onClick={() => (task.requires_photo ? setPhotoOpen(true) : doComplete())}
          className={cx(
            'flex size-11 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-95',
            status === 'overdue' ? 'border-red-400 text-red-500' : 'border-slate-300 text-slate-400',
            'hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600',
            complete.isPending && 'animate-pulse',
          )}
        >
          {task.requires_photo ? <Camera className="size-5" /> : <Check className="size-5" />}
        </button>
      ) : (
        <div
          className={cx(
            'flex size-11 shrink-0 items-center justify-center rounded-full',
            done ? 'bg-emerald-500 text-white' : awaiting ? 'bg-violet-100 text-violet-600' : 'bg-slate-100 text-slate-400',
          )}
        >
          {done ? <Check className="size-5" /> : awaiting ? <ShieldCheck className="size-5" /> : <Clock className="size-5" />}
        </div>
      )}

      <button className="min-w-0 flex-1 text-left" onClick={onOpen}>
        <div className={cx('text-[15px] font-medium leading-snug text-slate-900', done && 'line-through decoration-slate-400')}>
          {task.title}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          {task.due_at && (
            <span className={cx('inline-flex items-center gap-1', status === 'overdue' && 'font-medium text-red-600')}>
              <Clock className="size-3" />
              {fmtTime(task.due_at)}
            </span>
          )}
          {status !== 'pending' && <StatusBadge task={task} />}
          {task.priority === 'high' && <Badge tone="red">{t().priority.high}</Badge>}
          {task.requires_approval && !done && <Badge tone="violet">{t().tasks.requiresApproval}</Badge>}
          {task.rejection_note && task.status === 'in_progress' && <Badge tone="amber">{t().tasks.rejectedNote}</Badge>}
          {task.completed_by && (
            <span>
              {nameOf(task.completed_by)} · {fmtTime(task.completed_at)}
            </span>
          )}
        </div>
      </button>

      {isManager && awaiting && (
        <div className="flex shrink-0 gap-1">
          <Button
            size="sm"
            variant="success"
            loading={review.isPending}
            onClick={() => review.mutate({ id: task.id, approve: true }, { onError: toast.error })}
          >
            {t().tasks.approve}
          </Button>
          <Button size="sm" variant="secondary" icon={<Undo2 className="size-4" />} onClick={() => setRejectOpen(true)} aria-label={t().tasks.reject} />
        </div>
      )}

      <Modal
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
        title={task.title}
        footer={
          <Button variant="success" disabled={!photo} loading={complete.isPending} onClick={() => photo && doComplete(photo)}>
            {t().tasks.complete}
          </Button>
        }
      >
        <div className="space-y-4">
          <PhotoPicker locationId={locationId} kind="tasks" value={photo} onChange={setPhoto} label={t().tasks.completeWithPhoto} />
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
              review.mutate(
                { id: task.id, approve: false, note: rejectNote },
                { onSuccess: () => setRejectOpen(false), onError: toast.error },
              )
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
    </div>
  );
}
