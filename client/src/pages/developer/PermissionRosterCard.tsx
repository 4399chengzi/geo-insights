import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import {
  ClipboardList,
  ExternalLink,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@client/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { Textarea } from '@client/src/components/ui/textarea';
import { getApiErrorMessage, logDevError } from './api';
import {
  fetchPermissionRoster,
  generatePermissionRoster,
  savePermissionRoster,
} from './roster-api';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const ROSTER_DOC_URL = 'https://www.feishu.cn/';

const RosterSkeleton = () => (
  <Card className="m3-card shimmer-sweep">
    <CardHeader className="border-b border-md-outline-variant">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </CardHeader>
    <CardContent className="space-y-3 p-4">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-36 rounded-full" />
        <Skeleton className="h-8 w-36 rounded-full" />
      </div>
      <Skeleton className="h-80 w-full" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-4 w-72 max-w-full" />
        <Skeleton className="h-10 w-40 rounded-full" />
      </div>
    </CardContent>
  </Card>
);

const PermissionRosterCard = () => {
  const queryClient = useQueryClient();
  const [content, setContent] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data, isLoading, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['permission-roster-doc'],
    queryFn: fetchPermissionRoster,
    retry: false,
  });

  useEffect(() => {
    if (data) setContent(data.content);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () => savePermissionRoster({ content }),
    retry: false,
    onSuccess: (result) => {
      toast.success(`已写入《GEO权限名单》，共 ${result.blockCount} 段`);
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['permission-roster-doc'] });
    },
    onError: (saveError: unknown) => {
      logDevError('写入权限名单文档', saveError);
      toast.error(getApiErrorMessage(saveError, '写入飞书文档失败，请稍后重试'));
    },
  });

  const generateMutation = useMutation({
    mutationFn: generatePermissionRoster,
    retry: false,
    onSuccess: (draft) => {
      setContent(draft.content);
      toast.success('已按当前授权生成名单草稿，可编辑后保存');
    },
    onError: (generateError: unknown) => {
      logDevError('按授权生成权限名单', generateError);
      toast.error(getApiErrorMessage(generateError, '生成名单失败，请稍后重试'));
    },
  });

  if (isLoading) return <RosterSkeleton />;

  if (isError) {
    return (
      <Card className="m3-card">
        <CardHeader className="border-b border-md-outline-variant">
          <CardTitle className="md-title-medium flex items-center gap-2">
            <ClipboardList className="size-5" aria-hidden="true" />
            《GEO权限名单》文档
          </CardTitle>
          <CardDescription>编辑并保存《GEO权限名单》飞书文档正文</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          <div className="m3-panel space-y-2 px-4 py-3">
            <p className="md-title-small">暂时无法读取文档</p>
            <p className="md-body-medium whitespace-pre-wrap break-words text-md-on-surface-variant">
              {getApiErrorMessage(error, '飞书文档接口调用失败，请稍后重试。')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="m3-chip"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              重试
            </Button>
            <Button variant="outline" size="sm" className="m3-chip" asChild>
              <UniversalLink to={ROSTER_DOC_URL} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" aria-hidden="true" />
                打开文档
              </UniversalLink>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const lineCount = content
    .split(/\r?\n/)
    .filter((line: string) => line.trim().length > 0).length;

  return (
    <Card className="m3-card">
      <CardHeader className="border-b border-md-outline-variant">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <CardTitle className="md-title-medium flex items-center gap-2">
              <ClipboardList className="size-5" aria-hidden="true" />
              {data?.title || 'GEO权限名单'}
            </CardTitle>
            <CardDescription>
              编辑文档正文并整篇写回飞书；以「- 」开头的行保存为列表项，空行忽略。
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" className="m3-chip" asChild>
            <UniversalLink to={data?.docUrl ?? ROSTER_DOC_URL} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
              打开文档
            </UniversalLink>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="m3-chip"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`size-4 ${isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            从文档读取最新
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="m3-chip"
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
          >
            <Sparkles className="size-4" aria-hidden="true" />
            {generateMutation.isPending ? '生成中…' : '按当前授权生成'}
          </Button>
          {data?.fetchedAt && (
            <span className="md-body-small text-md-on-surface-variant">
              文档读取于 {dayjs(data.fetchedAt).format('YYYY-MM-DD HH:mm')}
              {data.revisionId != null ? ` · 版本 ${data.revisionId}` : ''}
            </span>
          )}
        </div>

        <Textarea
          aria-label="权限名单文档正文"
          value={content}
          onChange={(event) => setContent(event.target.value)}
          rows={18}
          className="md-body-medium min-h-[360px] font-mono leading-6"
          placeholder={'一、全部看板权限\n\n- 张三、李四'}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="md-body-small text-md-on-surface-variant">
            保存会整篇替换文档正文，文档标题保持不变；写入前请核对内容。
          </p>
          <Button
            onClick={() => setConfirmOpen(true)}
            disabled={lineCount === 0 || saveMutation.isPending}
          >
            <Save className="size-4" aria-hidden="true" />
            保存到飞书文档
          </Button>
        </div>
      </CardContent>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>写入《GEO权限名单》</DialogTitle>
            <DialogDescription>
              将整篇替换文档正文（共 {lineCount} 行），原正文会被覆盖且无法自动恢复。确认写入？
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              className="m3-chip"
              onClick={() => setConfirmOpen(false)}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? '写入中…' : '确认写入'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
};

export default PermissionRosterCard;
