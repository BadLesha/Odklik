import { AlertTriangle } from 'lucide-react';
import { useRouteError } from 'react-router';
import { Button, Card } from '@/components/ui';
import { t } from '@/i18n';

/** Friendly fallback instead of React Router's developer error screen. */
export function RouteError() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10">
      <Card className="w-full max-w-sm p-6 text-center">
        <AlertTriangle className="mx-auto mb-3 size-10 text-brand-700" />
        <h1 className="text-lg font-bold">{t().errors.pageTitle}</h1>
        <p className="mt-1 text-sm text-stone-500">{t().errors.pageHint}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={() => window.location.reload()}>{t().common.retry}</Button>
          <Button variant="secondary" onClick={() => window.location.assign('/')}>
            {t().errors.home}
          </Button>
        </div>
      </Card>
    </div>
  );
}
