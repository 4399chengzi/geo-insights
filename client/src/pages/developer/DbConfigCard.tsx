import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@client/src/components/ui/form';
import { Input } from '@client/src/components/ui/input';
import { Skeleton } from '@client/src/components/ui/skeleton';
import {
  getApiErrorMessage,
  getDevSettings,
  saveDbConfig,
  testSourceConnection,
  logDevError,
} from './api';
import type { SaveGeoDevDbConfigRequest } from '@shared/api.interface';

const dbSchema = z.object({
  host: z.string().min(1, '主机地址不能为空'),
  port: z
    .string()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 65535, '端口需为 1-65535 的整数'),
  user: z.string().min(1, '用户名不能为空'),
  database: z.string().min(1, '数据库名不能为空'),
  password: z.string().max(256),
});

type DbInput = z.input<typeof dbSchema>;
type DbOutput = z.output<typeof dbSchema>;

const DbConfigCard = () => {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useQuery({
    queryKey: ['developer-settings'],
    queryFn: getDevSettings,
  });
  const form = useForm<DbInput>({
    resolver: zodResolver(dbSchema),
    defaultValues: { host: '', port: '', user: '', database: '', password: '' },
  });
  useEffect(() => {
    if (settings) {
      form.reset({
        host: settings.db.host,
        port: String(settings.db.port),
        user: settings.db.user,
        database: settings.db.database,
        password: '',
      });
    }
  }, [settings, form]);

  const saveMutation = useMutation({
    mutationFn: (body: SaveGeoDevDbConfigRequest) => saveDbConfig(body),
    retry: false,
    onSuccess: () => {
      toast.success('连接信息已保存');
      queryClient.invalidateQueries({ queryKey: ['developer-settings'] });
    },
    onError: (error) => {
      logDevError('保存连接信息', error);
      toast.error(getApiErrorMessage(error, '保存失败，请稍后重试'));
    },
  });

  const testMutation = useMutation({
    mutationFn: () => testSourceConnection(),
    retry: false,
    onSuccess: (result) => {
      toast[result.ok ? 'success' : 'error'](result.message);
    },
    onError: (error) => {
      logDevError('测试连接', error);
      toast.error(getApiErrorMessage(error, '测试请求失败，请稍后重试'));
    },
  });

  const onSubmit: SubmitHandler<DbOutput> = (data) => {
    const request: SaveGeoDevDbConfigRequest = {
      host: data.host,
      port: Number(data.port),
      user: data.user,
      database: data.database,

    };
    saveMutation.mutate(request);
  };

  if (isLoading) {
    return (
      <Card className="m3-card shimmer-sweep">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-72" />
        </CardHeader>
        <CardContent className="space-y-3 p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="m3-card">
      <CardHeader className="border-b border-md-outline-variant">
        <CardTitle className="md-title-medium">数据库连接</CardTitle>
        <CardDescription className="md-body-small">
          配置 GEO 源数据库（MySQL）连接信息，用于连接测试与数据迁移。报告页运行数据始终使用应用内置
          PostgreSQL。{settings?.db.passwordSet ? '（服务器已配置密码）' : '（请在服务器设置 GEO_MYSQL_PASSWORD）'}
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4">
        <Form {...form}>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="flex flex-wrap gap-4">
              <FormField control={form.control} name="host" render={({ field }) => (
                <FormItem className="flex-1">
                  <FormLabel>主机地址</FormLabel>
                  <FormControl><Input placeholder="127.0.0.1" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="port" render={({ field }) => (
                <FormItem className="flex-1">
                  <FormLabel>端口</FormLabel>
                  <FormControl><Input inputMode="numeric" placeholder="3306" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
            <div className="flex flex-wrap gap-4">
              <FormField control={form.control} name="user" render={({ field }) => (
                <FormItem className="flex-1">
                  <FormLabel>用户名</FormLabel>
                  <FormControl><Input placeholder="geo_reader" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="database" render={({ field }) => (
                <FormItem className="flex-1">
                  <FormLabel>数据库名</FormLabel>
                  <FormControl><Input placeholder="geo_demo" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? '保存中…' : '保存连接信息'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="m3-chip"
                disabled={testMutation.isPending}
                onClick={() => testMutation.mutate()}
              >
                {testMutation.isPending ? '测试中…' : '测试连接（使用已保存配置）'}
              </Button>
            </div>
            {testMutation.data && (
              <div
                className={`rounded-md border p-4 ${
                  testMutation.data.ok
                    ? 'border-md-success/40 bg-md-success-container text-md-on-success-container'
                    : 'border-md-error/40 bg-md-error-container text-md-on-error-container'
                }`}
                data-ai-section-type="card-list"
              >
                <p className="md-body-medium font-medium">{testMutation.data.message}</p>
                {testMutation.data.ok && (
                  <p className="md-body-small mt-1">
                    源库共 {testMutation.data.tables.length} 张表，可在下方「数据迁移」中选择同步。
                  </p>
                )}
              </div>
            )}
          </form>
        </Form>
      </CardContent>
    </Card>
  );
};

export default DbConfigCard;
