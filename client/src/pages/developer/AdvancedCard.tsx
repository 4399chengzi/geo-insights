import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Label } from '@client/src/components/ui/label';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { Switch } from '@client/src/components/ui/switch';
import { getApiErrorMessage, getDevSettings, saveAdvanced, logDevError } from './api';
import type { GeoDevAdvancedConfig } from '@shared/api.interface';

const AdvancedCard = () => {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useQuery({
    queryKey: ['developer-settings'],
    queryFn: getDevSettings,
  });
  const [config, setConfig] = useState<GeoDevAdvancedConfig>({ autoRun: true, useCache: true });
  useEffect(() => {
    if (settings) setConfig(settings.advanced);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: (body: GeoDevAdvancedConfig) => saveAdvanced(body),
    retry: false,
    onSuccess: () => {
      toast.success('高级设置已保存，报告页下次进入生效');
      queryClient.invalidateQueries({ queryKey: ['developer-settings'] });
    },
    onError: (error) => {
      logDevError('保存高级设置', error);
      toast.error(getApiErrorMessage(error, '保存失败，请稍后重试'));
    },
  });

  if (isLoading) {
    return (
      <Card className="m3-card shimmer-sweep">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="m3-card">
      <CardHeader className="border-b border-md-outline-variant">
        <CardTitle className="md-title-medium">高级设置</CardTitle>
        <CardDescription className="md-body-small">
          控制报告页的自动化行为，保存后立即影响后续分析流程。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="m3-panel flex items-center justify-between gap-4 px-4 py-3">
          <div>
            <Label htmlFor="adv-auto-run">进入页面自动分析</Label>
            <p className="md-body-small mt-1 text-md-on-surface-variant">
              关闭后打开报告页不再自动生成报告，需手动点击「开始分析」。
            </p>
          </div>
          <Switch
            id="adv-auto-run"
            checked={config.autoRun}
            onCheckedChange={(checked: boolean) => setConfig((prev) => ({ ...prev, autoRun: checked }))}
          />
        </div>
        <div className="m3-panel flex items-center justify-between gap-4 px-4 py-3">
          <div>
            <Label htmlFor="adv-use-cache">读取历史报告缓存</Label>
            <p className="md-body-small mt-1 text-md-on-surface-variant">
              关闭后每次分析都强制调用大模型重新生成，不读取上次结果。
            </p>
          </div>
          <Switch
            id="adv-use-cache"
            checked={config.useCache}
            onCheckedChange={(checked: boolean) => setConfig((prev) => ({ ...prev, useCache: checked }))}
          />
        </div>
        <Button onClick={() => saveMutation.mutate(config)} disabled={saveMutation.isPending}>
          {saveMutation.isPending ? '保存中…' : '保存高级设置'}
        </Button>
      </CardContent>
    </Card>
  );
};

export default AdvancedCard;
