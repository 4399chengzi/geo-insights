import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  BarChart3,
  ClipboardList,
  Database,
  PackagePlus,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent } from '@client/src/components/ui/card';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { fetchDevAccess } from './api';
import DbConfigCard from './DbConfigCard';
import MigrationScriptCard from './MigrationScriptCard';
import AdvancedCard from './AdvancedCard';
import AccessCard from './AccessCard';
import PermissionRosterCard from './PermissionRosterCard';
import OperationLogCard from './OperationLogCard';
import ProductOnboardCard from './ProductOnboardCard';
import BatchReanalyzeCard from './BatchReanalyzeCard';
import AnalyticsOverviewCard from './AnalyticsOverviewCard';
import './developer-glass.css';

type SectionId =
  | 'overview'
  | 'access'
  | 'roster'
  | 'migration'
  | 'analyze'
  | 'onboard'
  | 'logs'
  | 'advanced';

const SECTIONS: Array<{
  id: SectionId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'overview',
    label: '报表概览',
    description: '应用访问统计与运营分析',
    icon: BarChart3,
  },
  {
    id: 'access',
    label: '报告权限',
    description: '按产品组配置查看与编辑人员',
    icon: Users,
  },
  {
    id: 'roster',
    label: '权限名单',
    description: '编辑并同步《GEO权限名单》飞书文档',
    icon: ClipboardList,
  },
  {
    id: 'migration',
    label: '数据迁移',
    description: '源库连接配置与增量同步',
    icon: Database,
  },
  {
    id: 'analyze',
    label: '重新分析',
    description: '多产品批量重新生成报告',
    icon: RefreshCw,
  },
  {
    id: 'onboard',
    label: '导入产品',
    description: '新建关注点与采集计划初始化',
    icon: PackagePlus,
  },
  {
    id: 'logs',
    label: '操作日志',
    description: '权限与分析操作审计记录',
    icon: ScrollText,
  },
  {
    id: 'advanced',
    label: '高级设置',
    description: '报告生成行为开关',
    icon: SlidersHorizontal,
  },
];

const SECTION_IDS: SectionId[] = SECTIONS.map((section) => section.id);

function readSectionFromHash(): SectionId {
  const raw = window.location.hash.replace('#', '') as SectionId;
  return SECTION_IDS.includes(raw) ? raw : 'access';
}

const SectionSkeleton = () => (
  <div className="shimmer-sweep space-y-4">
    {Array.from({ length: 2 }).map((_, i) => (
      <Card key={i} className="m3-card">
        <CardContent className="space-y-3 p-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    ))}
  </div>
);

const DeveloperPage: React.FC = () => {
  const { data: allowed, isLoading } = useQuery({
    queryKey: ['developer-access'],
    queryFn: fetchDevAccess,
    retry: false,
  });
  const [section, setSection] = useState<SectionId>(readSectionFromHash);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const onHashChange = () => setSection(readSectionFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const pickSection = (id: SectionId) => {
    setSection(id);
    window.location.hash = id;
  };

  const current = SECTIONS.find((item) => item.id === section);

  const renderSection = () => {
    switch (section) {
      case 'overview':
        return <AnalyticsOverviewCard />;
      case 'access':
        return <AccessCard />;
      case 'roster':
        return <PermissionRosterCard />;
      case 'migration':
        return (
          <div className="space-y-4">
            <DbConfigCard />
            <MigrationScriptCard />
          </div>

        );
      case 'analyze':
        return <BatchReanalyzeCard />;
      case 'onboard':
        return <ProductOnboardCard />;
      case 'logs':
        return <OperationLogCard />;
      case 'advanced':
        return <AdvancedCard />;
    }
  };

  const contentTransition = reduceMotion
    ? { duration: 0 }
    : { duration: 0.3, ease: [0.2, 0, 0, 1] as const };
  const indicatorTransition = reduceMotion
    ? { duration: 0 }
    : { type: 'tween' as const, duration: 0.3, ease: [0.2, 0, 0, 1] as const };

  const chipsRef = useRef<HTMLElement | null>(null);
  const [chipEdges, setChipEdges] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  const syncChipEdges = useCallback(() => {
    const el = chipsRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setChipEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    syncChipEdges();
    const el = chipsRef.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', syncChipEdges);
      return () => window.removeEventListener('resize', syncChipEdges);
    }
    const observer = new ResizeObserver(syncChipEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncChipEdges, allowed]);

  const chipMask =
    chipEdges.left && chipEdges.right
      ? 'linear-gradient(90deg, transparent 0, #000 16px, #000 calc(100% - 16px), transparent 100%)'
      : chipEdges.right
        ? 'linear-gradient(90deg, #000 0, #000 calc(100% - 16px), transparent 100%)'
        : chipEdges.left
          ? 'linear-gradient(90deg, transparent 0, #000 16px, #000 100%)'
          : undefined;

  return (
    <div className="dev-console m3-page min-h-screen">
      <header className="m3-bar sticky top-0 z-40">
        <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link to="/">
              <ArrowLeft className="size-4" aria-hidden="true" />
              返回报告页
            </Link>
          </Button>
          <div className="hidden h-6 w-px bg-md-outline-variant sm:block" aria-hidden="true" />
          <div className="hidden min-w-0 sm:block">
            <h1 className="md-title-medium truncate leading-none">开发者控制台</h1>
            <p className="md-body-small mt-1 truncate leading-none text-md-on-surface-variant">
              GEO 洞察报告数据与权限管理
            </p>
          </div>
          {current && (
            <span className="m3-chip ml-auto hidden items-center gap-2 px-3 py-1 md:inline-flex">
              <current.icon className="size-4" aria-hidden="true" />
              <span className="md-label-medium">{current.label}</span>
            </span>
          )}
        </div>
      </header>

      {isLoading ? (
        <div className="mx-auto max-w-4xl px-4 py-8 lg:px-8">
          <SectionSkeleton />
        </div>
      ) : allowed ? (
        <div className="flex">
          <aside className="dev-nav-rail sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 flex-col lg:flex">
            <nav aria-label="开发者控制台目录" className="flex-1 overflow-y-auto px-3 py-4">
              <p className="md-label-medium px-4 pb-2 text-md-on-surface-variant">功能导航</p>
              <ul className="space-y-1">
                {SECTIONS.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => pickSection(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className="dev-nav-item group relative flex w-full items-center gap-3 px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-md-primary/50"
                      >
                        {active && (
                          <motion.span
                            layoutId="dev-nav-indicator"
                            transition={indicatorTransition}
                            className="dev-nav-indicator absolute inset-0"
                            aria-hidden="true"
                          />
                        )}
                        <Icon className="relative size-5 shrink-0" aria-hidden="true" />
                        <span className="relative min-w-0">
                          <span className="md-label-large block truncate">{item.label}</span>
                          <span className="md-body-small block truncate text-md-on-surface-variant">
                            {item.description}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="border-t border-md-outline-variant px-4 py-4">
              <p className="md-body-small text-md-on-surface-variant">白名单成员可访问本控制台</p>
            </div>
          </aside>

          <main className="min-w-0 flex-1 px-4 py-6 lg:px-8 lg:py-8">
            <nav
              ref={chipsRef}
              aria-label="开发者控制台目录"
              onScroll={syncChipEdges}
              style={{ maskImage: chipMask, WebkitMaskImage: chipMask }}
              className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden"
            >
              {SECTIONS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => pickSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`m3-chip md-label-large flex shrink-0 items-center gap-2 px-4 py-2 ${
                      active ? 'dev-chip-active' : ''
                    }`}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="mx-auto max-w-5xl">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={section}
                  initial={reduceMotion ? undefined : { opacity: 0, y: 12 }}
                  animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={contentTransition}
                >
                  {current && (
                    <div className="mb-4 flex items-center gap-4">
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-md-primary-container text-md-on-primary-container">
                        <current.icon className="size-6" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="md-title-large truncate">{current.label}</h2>
                        <p className="md-body-small text-md-on-surface-variant">{current.description}</p>
                      </div>
                      <div className="ml-4 hidden h-px flex-1 bg-md-outline-variant sm:block" aria-hidden="true" />
                    </div>
                  )}
                  {renderSection()}
                </motion.div>
              </AnimatePresence>
            </div>
          </main>
        </div>
      ) : (
        <div className="mx-auto max-w-4xl px-4 py-8 lg:px-8">
          <Card className="m3-card">
            <CardContent className="flex flex-col items-center gap-3 p-16 text-center">
              <ShieldAlert className="size-10 text-md-on-surface-variant" aria-hidden="true" />
              <p className="md-title-medium">无访问权限</p>
              <p className="md-body-medium text-md-on-surface-variant">
                开发者控制台仅对开发者本人开放，当前账号不在开发者白名单内。
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default DeveloperPage;
