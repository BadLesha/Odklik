import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Outlet, createBrowserRouter, useLocation } from 'react-router';
import { Loading } from '@/components/ui';
import { ForgotPasswordPage, InvitePage, LoginPage, ResetPasswordPage, SignupPage } from '@/features/auth/AuthPages';
import { CreateLocationPage } from '@/features/onboarding/CreateLocationPage';
import { MyTasksPage } from '@/features/tasks/MyTasksPage';
import { AppShell, HomeRedirect, RequireRole } from './AppShell';
import { useAuth } from './auth';
import { RouteError } from './RouteError';

const ChecklistsPage = lazy(() => import('@/features/checklists/ChecklistsPage').then((m) => ({ default: m.ChecklistsPage })));
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const HandoverPage = lazy(() => import('@/features/handover/HandoverPage').then((m) => ({ default: m.HandoverPage })));
const IssuesPage = lazy(() => import('@/features/issues/IssuesPage').then((m) => ({ default: m.IssuesPage })));
const LogsPage = lazy(() => import('@/features/logs/LogsPage').then((m) => ({ default: m.LogsPage })));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const SetupPage = lazy(() => import('@/features/setup/SetupPage').then((m) => ({ default: m.SetupPage })));
const ShiftsPage = lazy(() => import('@/features/shifts/ShiftsPage').then((m) => ({ default: m.ShiftsPage })));
const StaffPage = lazy(() => import('@/features/staff/StaffPage').then((m) => ({ default: m.StaffPage })));
const TrainingPage = lazy(() => import('@/features/training/TrainingPage').then((m) => ({ default: m.TrainingPage })));

const page = (el: ReactNode) => <Suspense fallback={<Loading />}>{el}</Suspense>;

function RequireAuth() {
  const { session, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return <Outlet />;
}

const managers = ['owner', 'manager'] as const;

export const router = createBrowserRouter([
  {
  errorElement: <RouteError />,
  children: [
  { path: '/login', element: <LoginPage /> },
  { path: '/registracia', element: <SignupPage /> },
  { path: '/zabudnute-heslo', element: <ForgotPasswordPage /> },
  { path: '/nove-heslo', element: <ResetPasswordPage /> },
  { path: '/pozvanka/:token', element: <InvitePage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/nova-prevadzka', element: <CreateLocationPage /> },
      {
        element: <AppShell />,
        children: [
          { index: true, element: <HomeRedirect /> },
          { path: 'prehlad', element: page(<RequireRole roles={[...managers]}><DashboardPage /></RequireRole>) },
          { path: 'ulohy', element: <MyTasksPage /> },
          { path: 'checklisty', element: page(<ChecklistsPage />) },
          { path: 'zmeny', element: page(<ShiftsPage />) },
          { path: 'odovzdavka', element: page(<HandoverPage />) },
          { path: 'zamestnanci', element: page(<RequireRole roles={[...managers]}><StaffPage /></RequireRole>) },
          { path: 'zaskolenie', element: page(<TrainingPage />) },
          { path: 'hlasenia', element: page(<IssuesPage />) },
          { path: 'zaznamy', element: page(<LogsPage />) },
          { path: 'nastavenie-ai', element: page(<RequireRole roles={['owner']}><SetupPage /></RequireRole>) },
          { path: 'nastavenia', element: page(<SettingsPage />) },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
  ],
  },
]);
