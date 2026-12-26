import React, { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  CircleAlert,
  CircleCheck,
  Database,
  FileSpreadsheet,
  PackagePlus,
  RefreshCw,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { Badge } from '@client/src/components/ui/badge';
import { Button } from '@client/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@client/src/components/ui/card';
import { Checkbox } from '@client/src/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { Input } from '@client/src/components/ui/input';
import { Label } from '@client/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@client/src/components/ui/select';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { GEO_CONCERN_TYPE_LABELS } from '@shared/api.interface';
import type {
  GeoOnboardExecuteResult,
  GeoOnboardOptions,
  GeoOnboardPreviewResult,
  GeoOnboardRecognizeResult,
} from '@shared/api.interface';
import { executeOnboard, fetchOnboardOptions, previewOnboard, recognizeOnboard } from './onboard-api';
import { parseOnboardExcel } from './onboard-excel';
import { getApiErrorMessage } from './api';

const DEFAULT_TEMPLATE_PRODUCT = '示例组G口服液';

const DOSAGE_SUFFIX =
  /(口服液|注射液|滴丸|胶囊|颗粒|乳膏|软膏|糖浆|口服溶液|含片|滴眼液|混悬液|喷雾剂|气雾剂|洗剂|凝胶|栓|贴膏|丸|片)$/;

function defaultPlanName(product: string): string {
  if (!product) return '';
  const trimmed = product.replace(DOSAGE_SUFFIX, '');
  return trimmed || product;
}

function toggleInSet(set: Set<string>, value: string): Set<string> {
  const next = new Set(set);
  if (next.has(value)) {
    next.delete(value);
  } else {
    next.add(value);
  }
  return next;
}

function OptionToggleList({
  options,
  selected,
  onToggle,
  onToggleAll,
  searchPlaceholder,
  emptyText,
}: {
  options: Array<{ key: string; label: string; disabled?: boolean }>;
  selected: Set<string>;
  onToggle: (key: string) => void;
  onToggleAll: (checked: boolean) => void;
  searchPlaceholder: string;
  emptyText: string;
}) {
  const [search, setSearch] = useState('');
  const keyword = search.trim();
  const filtered = keyword
    ? options.filter((option) => option.label.toLowerCase().includes(keyword.toLowerCase()))
    : options;
  const selectable = options.filter((option) => !option.disabled);
  const allChecked = selectable.length > 0 && selectable.every((option) => selected.has(option.key));

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={searchPlaceholder}
            className="h-8 pl-8 text-sm"
            aria-label={searchPlaceholder}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="m3-chip h-8 px-3"
          onClick={() => onToggleAll(!allChecked)}
          disabled={selectable.length === 0}
        >
          {allChecked ? '清空' : '全选'}
        </Button>
      </div>
      <div className="m3-panel max-h-56 space-y-0.5 overflow-y-auto p-2">
        {filtered.length === 0 ? (
          <p className="md-body-small py-4 text-center text-md-on-surface-variant">{emptyText}</p>
        ) : (
          filtered.map((option) => (
            <label
              key={option.key}
              className={`md-body-medium flex cursor-pointer items-start gap-2 rounded-sm px-2 py-1 transition-colors ${
                option.disabled ? 'cursor-not-allowed opacity-50' : 'hover:bg-md-surface-container'
              }`}
            >
              <Checkbox
                checked={selected.has(option.key)}
                onCheckedChange={() => {
                  if (!option.disabled) onToggle(option.key);
                }}
                disabled={option.disabled}
                className="mt-1"
                aria-label={option.label}
              />
              <span className="min-w-0 break-words leading-snug">{option.label}</span>
            </label>
          ))
        )}
      </div>
      <p className="md-body-small text-md-on-surface-variant">已选 {selected.size} 项</p>
    </div>
  );
}

function ExcelFileInput({
  label,
  file,
  onPick,
}: {
  label: string;
  file: File | null;
  onPick: (file: File | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <Label className="md-label-medium">{label}</Label>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        aria-label={label}
        onChange={(event) => {
          onPick(event.target.files?.[0] ?? null);
          event.target.value = '';
        }}
      />
      <div className="flex min-w-0 items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="m3-chip" onClick={() => inputRef.current?.click()}>
          <Upload aria-hidden="true" />
          选择文件
        </Button>
        {file ? (
          <span className="md-body-small flex min-w-0 flex-1 items-center gap-1">
            <span className="truncate" title={file.name}>{file.name}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-6 shrink-0"
              aria-label={`移除已选的${label}`}
              onClick={() => onPick(null)}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </span>
        ) : (
          <span className="md-body-small text-md-on-surface-variant">未选择</span>
        )}
      </div>
    </div>
  );
}

const ProductOnboardCard: React.FC = () => {
  const optionsQuery = useQuery<GeoOnboardOptions>({
    queryKey: ['onboard-options'],
    queryFn: fetchOnboardOptions,
    retry: false,
  });
  const options = optionsQuery.data;

  const [templateProduct, setTemplateProduct] = useState(DEFAULT_TEMPLATE_PRODUCT);
  const [mainProduct, setMainProduct] = useState('');
  const [competitors, setCompetitors] = useState<Set<string>>(new Set());
  const [promptIds, setPromptIds] = useState<Set<string>>(new Set());
  const [planName, setPlanName] = useState('');
  const [planNameTouched, setPlanNameTouched] = useState(false);
  const [preview, setPreview] = useState<GeoOnboardPreviewResult | null>(null);
  const [executeResult, setExecuteResult] = useState<GeoOnboardExecuteResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [productFile, setProductFile] = useState<File | null>(null);
  const [questionFile, setQuestionFile] = useState<File | null>(null);
  const [recognizeResult, setRecognizeResult] = useState<GeoOnboardRecognizeResult | null>(null);

  const products = options?.products ?? [];
  const prompts = options?.prompts ?? [];

  const productOptions = useMemo(
    () =>
      products
        .filter((product) => product.name !== mainProduct)
        .map((product) => ({ key: product.name, label: product.name })),
    [products, mainProduct],
  );

  const promptOptions = useMemo(
    () =>
      prompts.map((prompt) => ({
        key: prompt.id,
        label: prompt.text,
        disabled: prompt.status === 2,
      })),
    [prompts],
  );

  const pickMainProduct = (name: string) => {
    setMainProduct(name);
    setCompetitors((prev) => {
      const next = new Set(prev);
      next.delete(name);
      return next;
    });
    if (!planNameTouched) setPlanName(defaultPlanName(name));
  };

  const recognizeMutation = useMutation({
    mutationFn: async (): Promise<GeoOnboardRecognizeResult> => {
      if (!productFile || !questionFile) {
        throw new Error('请先选择产品数据与问题清单两个 Excel 文件');
      }
      const parsed = await parseOnboardExcel(productFile, questionFile);
      return recognizeOnboard(parsed);
    },
    retry: false,
    onSuccess: (result) => {
      setRecognizeResult(result);
      setPreview(null);
      setExecuteResult(null);
      if (result.mainProduct && products.some((product) => product.name === result.mainProduct)) {
        pickMainProduct(result.mainProduct);
      }
      setCompetitors(new Set(result.competitors));
      setPromptIds(new Set(result.promptIds));
      if (result.planName) {
        setPlanName(result.planName);
      }
      toast.success('识别完成，表单已回填，请核对后生成方案');
    },
    onError: (error) => {
      const localMessage = error instanceof Error && !(error as { response?: unknown }).response
        ? error.message
        : '';
      toast.error(getApiErrorMessage(error, localMessage || 'AI 识别失败'));
    },
  });

  const previewMutation = useMutation({
    mutationFn: previewOnboard,
    retry: false,
    onSuccess: (result) => {
      setPreview(result);
      setExecuteResult(null);
      if (result.ok) {
        toast.success('方案已生成，请核对后确认写入');
      }
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, '生成方案失败'));
    },
  });

  const executeMutation = useMutation({
    mutationFn: executeOnboard,
    retry: false,
    onSuccess: (result) => {
      setExecuteResult(result);
      setConfirmOpen(false);
      toast.success(result.message);
      optionsQuery.refetch();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, '写入失败'));
      setConfirmOpen(false);
    },
  });

  const formReady = mainProduct.length > 0 && promptIds.size > 0 && planName.trim().length > 0;

  const runPreview = () => {
    setExecuteResult(null);
    previewMutation.mutate({
      templateProduct,
      mainProduct,
      competitors: [...competitors],
      promptIds: [...promptIds],
      planName: planName.trim(),
    });
  };

  const canConfirm = preview?.ok === true && (preview.concernsToCreate.length > 0 || preview.planPromptsToLink > 0);

  return (
    <Card className="m3-card">
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b border-md-outline-variant sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <CardTitle className="md-title-medium">导入产品</CardTitle>
          <CardDescription className="md-body-small">
            为新产品在源库创建关注点（主体、快照、流水、问题关联）与每日采集计划。全程先核对再写入：仅写 6 张配置表，事务保护，失败整体回滚，重复执行幂等跳过。
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="m3-chip"
          onClick={() => optionsQuery.refetch()}
          disabled={optionsQuery.isFetching}
        >
          <RefreshCw aria-hidden="true" />
          刷新
        </Button>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="space-y-3 rounded-md border border-md-primary/30 bg-md-primary-container p-4">
          <div className="flex items-start gap-2">
            <FileSpreadsheet className="mt-1 size-4 shrink-0 text-md-on-primary-container" aria-hidden="true" />
            <div className="space-y-1">
              <p className="md-title-small">智能识别</p>
              <p className="md-body-small text-md-on-surface-variant">
                上传产品数据与问题清单两个 Excel（「导入数据」工作表），AI 自动识别主产品、竞品与问题并与源库匹配，回填下方表单。
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <ExcelFileInput label="产品数据 Excel" file={productFile} onPick={setProductFile} />
            <ExcelFileInput label="问题清单 Excel" file={questionFile} onPick={setQuestionFile} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={recognizeMutation.isPending || !productFile || !questionFile}
              onClick={() => recognizeMutation.mutate()}
            >
              <Sparkles aria-hidden="true" />
              {recognizeMutation.isPending ? 'AI 识别中…' : '上传并识别'}
            </Button>
            {recognizeMutation.isPending && (
              <p className="md-body-small text-md-on-surface-variant">AI 匹配约需 10~30 秒，请稍候…</p>
            )}
          </div>
          {recognizeResult && (
            <div className="m3-panel space-y-2 px-4 py-3 md-body-small">
              <p className="md-label-large">{recognizeResult.message}</p>
              {recognizeResult.competitorUnmatched.length > 0 && (
                <p className="text-md-on-surface-variant">
                  竞品未在源库匹配到（不回填）：{recognizeResult.competitorUnmatched.join('、')}
                </p>
              )}
              {recognizeResult.questionUnmatched.length > 0 && (
                <p className="text-md-on-surface-variant">
                  有 {recognizeResult.questionUnmatched.length} 个问题未在源库匹配到，不回填
                </p>
              )}
              {recognizeResult.droppedInvalid.length > 0 && (
                <p className="text-md-error">
                  AI 返回的以下项不在源库清单内，已丢弃：{recognizeResult.droppedInvalid.join('；')}
                </p>
              )}
            </div>
          )}
        </div>

        {optionsQuery.isLoading ? (
          <div className="shimmer-sweep space-y-3">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : optionsQuery.isError ? (
          <div className="flex items-center gap-2 rounded-sm border border-md-error/40 bg-md-error-container px-4 py-3 md-body-medium text-md-on-error-container">
            <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
            <span>源库连接失败：{getApiErrorMessage(optionsQuery.error, '无法读取产品与问题列表')}。请先在「数据迁移」分区确认连接配置。</span>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="md-label-medium">模板产品（复制关注点口径）</Label>
                <Select value={templateProduct || undefined} onValueChange={setTemplateProduct}>
                  <SelectTrigger className="w-full" aria-label="模板产品">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((product) => (
                      <SelectItem key={product.id} value={product.name}>
                        {product.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="md-label-medium">主产品（待导入）</Label>
                <Select value={mainProduct || undefined} onValueChange={pickMainProduct}>
                  <SelectTrigger className="w-full" aria-label="主产品">
                    <SelectValue placeholder="选择要导入的产品" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((product) => (
                      <SelectItem key={product.id} value={product.name}>
                        {product.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="md-body-small text-md-on-surface-variant">
                  必须与源库产品名完全一致，产品与问题由平台导入，这里不创建。
                </p>
              </div>
              <div className="space-y-2">
                <Label className="md-label-medium">采集计划名</Label>
                <Input
                  value={planName}
                  onChange={(event) => {
                    setPlanName(event.target.value);
                    setPlanNameTouched(true);
                  }}
                  placeholder="默认按主产品名生成，可修改"
                  maxLength={80}
                  aria-label="采集计划名"
                />
              </div>
              <div className="space-y-2">
                <Label className="md-label-medium">竞品（决定竞品提及率差 / 推荐对比胜率条数）</Label>
                <OptionToggleList
                  options={productOptions}
                  selected={competitors}
                  onToggle={(key) => setCompetitors((prev) => toggleInSet(prev, key))}
                  onToggleAll={(checked) =>
                    setCompetitors(checked ? new Set(productOptions.map((option) => option.key)) : new Set())
                  }
                  searchPlaceholder="搜索竞品名"
                  emptyText="没有匹配的产品"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="md-label-medium">问题（关注点与计划共用）</Label>
              <OptionToggleList
                options={promptOptions}
                selected={promptIds}
                onToggle={(key) => setPromptIds((prev) => toggleInSet(prev, key))}
                onToggleAll={(checked) =>
                  setPromptIds(
                    checked
                      ? new Set(promptOptions.filter((option) => !option.disabled).map((option) => option.key))
                      : new Set(),
                  )
                }
                searchPlaceholder="搜索问题正文"
                emptyText="没有匹配的问题"
              />
              <Button
                className="w-full"
                disabled={!formReady || previewMutation.isPending}
                onClick={runPreview}
              >
                <PackagePlus aria-hidden="true" />
                {previewMutation.isPending ? '正在核对…' : '核对并生成方案'}
              </Button>
            </div>
          </div>
        )}

        {previewMutation.isPending && !preview && (
          <div className="shimmer-sweep">
            <Skeleton className="h-48 w-full" />
          </div>
        )}

        {preview && (
          <div className="m3-panel space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="size-4 text-md-primary" aria-hidden="true" />
              <p className="md-title-small">
                {preview.message}（源库 {preview.database}）
              </p>
            </div>

            {preview.missingProducts.length > 0 && (
              <div className="rounded-sm border border-md-error/40 bg-md-error-container px-4 py-2 md-body-small text-md-on-error-container">
                源库中查不到的产品：{preview.missingProducts.join('、')}
              </div>
            )}
            {preview.missingPrompts.length > 0 && (
              <div className="rounded-sm border border-md-error/40 bg-md-error-container px-4 py-2 md-body-small text-md-on-error-container">
                查不到或已归档的问题：{preview.missingPrompts.length} 个，请重新选择
              </div>
            )}

            {preview.ok && (
              <>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2 sm:grid-cols-4">
                  <div className="rounded-sm bg-md-surface-container-lowest px-4 py-3">
                    <p className="md-body-small text-md-on-surface-variant">待建关注点</p>
                    <p className="md-title-large tabular-nums text-md-primary">{preview.concernsToCreate.length}</p>
                  </div>
                  <div className="rounded-sm bg-md-surface-container-lowest px-4 py-3">
                    <p className="md-body-small text-md-on-surface-variant">幂等跳过</p>
                    <p className="md-title-large tabular-nums">{preview.skippedExisting.length}</p>
                  </div>
                  <div className="rounded-sm bg-md-surface-container-lowest px-4 py-3">
                    <p className="md-body-small text-md-on-surface-variant">计划时间（北京）</p>
                    <p className="md-title-large tabular-nums">{preview.planTimeBeijing.slice(0, 5)}</p>
                  </div>
                  <div className="rounded-sm bg-md-surface-container-lowest px-4 py-3">
                    <p className="md-body-small text-md-on-surface-variant">预计写入 SQL</p>
                    <p className="md-title-large tabular-nums">{preview.sqlCount}</p>
                  </div>
                </div>
                <p className="md-body-small text-md-on-surface-variant">
                  计划「{preview.planName}」
                  {preview.planExists
                    ? '已存在，将只补挂缺失的问题，不修改执行时间'
                    : '为新建，执行时间取现有最晚计划 +3 小时并避开占用档期'}
                  ；每条关注点写入主体、快照、流水各 1 条并挂接 {preview.promptCount} 个问题。
                </p>

                {preview.concernsToCreate.length > 0 && (
                  <div className="m3-panel max-h-64 space-y-1 overflow-y-auto p-2">
                    {preview.concernsToCreate.map((item) => (
                      <div key={item.name} className="md-body-medium flex items-center gap-2 px-2 py-1">
                        <Badge variant="secondary" className="md-label-medium shrink-0 font-normal">
                          {GEO_CONCERN_TYPE_LABELS[item.type] ?? `类型 ${item.type}`}
                        </Badge>
                        <span className="min-w-0 break-words">{item.name}</span>
                      </div>
                    ))}
                  </div>
                )}
                {preview.skippedTemplateTypes.length > 0 && (
                  <p className="md-body-small text-md-on-surface-variant">
                    模板中以下类型与产品强绑定，按规范跳过：{preview.skippedTemplateTypes.join('、')}
                  </p>
                )}
                {preview.skippedExisting.length > 0 && (
                  <p className="md-body-small text-md-on-surface-variant">
                    已存在、幂等跳过 {preview.skippedExisting.length} 条（重复执行不产生新记录）
                  </p>
                )}

                {canConfirm && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button variant="destructive" onClick={() => setConfirmOpen(true)} disabled={executeMutation.isPending}>
                      确认导入并写入
                    </Button>
                    <p className="md-body-small text-md-on-surface-variant">
                      写入由事务保护，失败整体回滚；确认凭据 5 分钟内有效。
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {executeResult && (
          <div className="space-y-3 rounded-md border border-md-success/40 bg-md-success-container p-4">
            <div className="flex items-center gap-2">
              <CircleCheck className="size-4 text-md-on-success-container" aria-hidden="true" />
              <p className="md-title-small">{executeResult.message}</p>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-2 sm:grid-cols-6">
              {[
                ['关注点主体', executeResult.concerns],
                ['资料快照', executeResult.concernVersions],
                ['操作流水', executeResult.concernLogs],
                ['问题关联', executeResult.concernPrompts],
                ['采集计划', executeResult.plans],
                ['计划问题', executeResult.planPrompts],
              ].map(([label, count]) => (
                <div key={String(label)} className="rounded-sm bg-md-surface-container-lowest px-4 py-3">
                  <p className="md-body-small text-md-on-surface-variant">{label}</p>
                  <p className="md-title-medium tabular-nums">{String(count)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent className="max-h-[85dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>确认写入源库？</DialogTitle>
              <DialogDescription>
                将向源库 {preview?.database ?? ''} 写入约 {preview?.sqlCount ?? 0} 条记录（关注点四件套 + 采集计划），事务保护、失败整体回滚。仅写 6 张配置表，不会改动产品、品牌、公司与问题主数据。
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" className="m3-chip">取消</Button>
              </DialogClose>
              <Button
                variant="destructive"
                onClick={() => {
                  if (preview?.confirmToken) executeMutation.mutate(preview.confirmToken);
                }}
                disabled={executeMutation.isPending}
              >
                {executeMutation.isPending ? '正在写入…' : '确认写入'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

export default ProductOnboardCard;
