import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { Card, CardContent } from '@client/src/components/ui/card';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { fetchReportAccess } from '@client/src/pages/geo-agent/data';
import { EDITOR_SHELL_HTML } from './editorShell';
import { mountReportEditor } from './editorRuntime';
import '@client/src/styles/legacy-editor.css';
import './editor-m3.css';

const ReportEditorPage: React.FC = () => {
  const { data: access, isLoading, isError } = useQuery({
    queryKey: ['report-access-view'],
    queryFn: fetchReportAccess,
    retry: false,
  });

  const category = new URLSearchParams(window.location.search).get('category');
  const canEdit =
    !category || Boolean(access && access.editableCategories.includes(category));

  useEffect(() => {
    if (isLoading || !canEdit) return;
    document.title = 'GEO 报告编辑器';
    const cleanup = mountReportEditor();
    return cleanup;
  }, [isLoading, canEdit]);

  if (isLoading) {
    return (
      <div className="m3-page min-h-screen p-4 sm:p-6">
        <div className="shimmer-sweep mx-auto max-w-3xl space-y-4">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-[60vh] w-full" />
        </div>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="m3-page flex min-h-screen items-start justify-center px-4 py-8">
        <Card className="w-full max-w-3xl">
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <ShieldAlert className="h-10 w-10 text-md-primary" aria-hidden="true" />
            <p className="md-title-medium text-md-on-surface">
              {isError ? '权限校验服务暂时不可用' : '您没有编辑报告的权限'}
            </p>
            <p className="md-body-small text-md-on-surface-variant">
              {isError
                ? '请刷新重试；若持续出现请联系管理员。'
                : '如需修改报告内容，请联系管理员开通编辑权限。'}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <div dangerouslySetInnerHTML={{ __html: EDITOR_SHELL_HTML }} />;
};

export default ReportEditorPage;
