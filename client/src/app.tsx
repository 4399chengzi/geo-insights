import { lazy, Suspense, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';

import { Skeleton } from '@client/src/components/ui/skeleton';
import { usePageViewTracker } from '@client/src/hooks/use-page-view-tracker';
import GeoAgentPage from './pages/geo-agent/GeoAgentPage';

const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'));
const DashboardAnswerPage = lazy(() => import('./pages/dashboard/DashboardAnswerPage'));
const DeveloperPage = lazy(() => import('./pages/developer/DeveloperPage'));
const ReportEditorPage = lazy(() => import('./pages/report-editor/ReportEditorPage'));
const MetricsDictionaryPage = lazy(() => import('./pages/metrics-dictionary/MetricsDictionaryPage'));
const NotFound = lazy(() => import('./pages/NotFound/NotFound'));

const PageFallback = () => (
  <div className="space-y-3 p-6">
    <Skeleton className="h-8 w-1/3" />
    <Skeleton className="h-40 w-full" />
  </div>
);

const page = (node: ReactNode) => <Suspense fallback={<PageFallback />}>{node}</Suspense>;

const RoutesComponent = () => {
  usePageViewTracker();

  return (
    <Routes>
      <Route path="/" element={<GeoAgentPage />} />
      <Route path="/editor" element={page(<ReportEditorPage />)} />
      <Route path="/metrics" element={page(<MetricsDictionaryPage />)} />
      <Route path="/developer" element={page(<DeveloperPage />)} />
      <Route path="/dashboard" element={page(<DashboardPage />)} />
      <Route path="/dashboard/answer/:attemptId" element={page(<DashboardAnswerPage />)} />
      <Route path="*" element={page(<NotFound />)} />
    </Routes>
  );
};

export default RoutesComponent;
