import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { registerSW } from 'virtual:pwa-register';
import { AuthProvider } from '@/app/auth';
import { LocationProvider } from '@/app/location';
import { router } from '@/app/router';
import { ToastProvider } from '@/components/ui';
import { setLocale } from '@/i18n';
import { supabaseConfigured } from '@/lib/supabase';
import './index.css';

setLocale('sk');
registerSW({ immediate: true });

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
    mutations: { retry: 0 }, // never auto-repeat writes
  },
});

const root = createRoot(document.getElementById('root')!);

if (!supabaseConfigured) {
  root.render(
    <div style={{ padding: 24, fontFamily: 'system-ui' }}>
      Chýba konfigurácia: nastavte VITE_SUPABASE_URL a VITE_SUPABASE_ANON_KEY (pozri README).
    </div>,
  );
} else {
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <LocationProvider>
              <RouterProvider router={router} />
            </LocationProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
