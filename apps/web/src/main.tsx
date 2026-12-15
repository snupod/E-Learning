import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './globals.css';
import './styles.css';
import App from './App.js';
import { bindAuthFailure, useAuthStore } from './lib/auth-store.js';

// Faro (observability frontend) menyala paling awal — dinamis agar tak
// menambah berat bundle bila VITE_FARO_URL tidak diset.
if (import.meta.env.VITE_FARO_URL) {
  import('./telemetry/faro.js').then((m) => m.startFaro());
}

function AccountApp() {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
  }));
  useEffect(() => () => queryClient.clear(), [queryClient]);
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><App /></BrowserRouter>
    </QueryClientProvider>
  );
}

function AccountBoundary() {
  const userId = useAuthStore((s) => s.user?.id ?? 'guest');
  // Remount component state and isolate even late query/mutation results by account.
  return <AccountApp key={userId} />;
}

bindAuthFailure();
useAuthStore
  .getState()
  .boot()
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <AccountBoundary />
      </StrictMode>,
    );
  });
