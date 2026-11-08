import { useQuery } from '@tanstack/react-query';
import { Camera, ImageOff, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { t } from '@/i18n';
import { signedPhotoUrl, uploadPhoto, type PhotoKind } from '@/lib/photos';
import { Button, Spinner, useToast } from './ui';

/** Shows a photo from the private bucket via a short-lived signed URL. */
export function StoredPhoto({ path, className }: { path: string; className?: string }) {
  const q = useQuery({ queryKey: ['photo', path], queryFn: () => signedPhotoUrl(path), staleTime: 50 * 60_000 });
  if (q.isLoading) return <div className="flex h-32 items-center justify-center rounded-lg bg-slate-100"><Spinner /></div>;
  if (!q.data) return <div className="flex h-32 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><ImageOff /></div>;
  return (
    <a href={q.data} target="_blank" rel="noreferrer">
      <img src={q.data} alt="" className={className ?? 'max-h-64 rounded-lg object-cover'} />
    </a>
  );
}

/** Camera/file picker that uploads immediately and returns the storage path. */
export function PhotoPicker({
  locationId,
  kind,
  value,
  onChange,
  label,
}: {
  locationId: string;
  kind: PhotoKind;
  value: string | null;
  onChange: (path: string | null) => void;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const toast = useToast();

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setBusy(true);
          try {
            const path = await uploadPhoto(locationId, kind, file);
            setPreview(URL.createObjectURL(file));
            onChange(path);
          } catch (err) {
            toast.error(err);
          } finally {
            setBusy(false);
          }
        }}
      />
      {value ? (
        <div className="relative inline-block">
          {preview ? <img src={preview} alt="" className="max-h-48 rounded-lg" /> : <StoredPhoto path={value} />}
          <button
            type="button"
            className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
            aria-label={t().common.removePhoto}
            onClick={() => {
              setPreview(null);
              onChange(null);
            }}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <Button variant="secondary" loading={busy} icon={<Camera className="size-4" />} onClick={() => input.current?.click()}>
          {label ?? t().common.addPhoto}
        </Button>
      )}
    </div>
  );
}
