import { useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@client/src/components/ui/card';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { fetchAccessView } from './permissions-api';
import ProductAccessSection from './permissions/ProductAccessSection';
import AllProductsSection from './permissions/AllProductsSection';
import UserLookupSection from './permissions/UserLookupSection';
import PermissionChangesCard from './permissions/PermissionChangesCard';

const ManagerSkeleton = () => (
  <Card className="m3-card shimmer-sweep">
    <CardHeader className="border-b border-md-outline-variant">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-4 w-full max-w-xl" />
    </CardHeader>
    <CardContent className="space-y-4 p-4">
      {Array.from({ length: 3 }).map((_, index: number) => (
        <div key={index} className="m3-panel space-y-3 px-4 py-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ))}
    </CardContent>
  </Card>
);

const PermissionManager = () => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['geo-report-access'],
    queryFn: fetchAccessView,
    retry: false,
  });

  if (isLoading) return <ManagerSkeleton />;

  if (isError || !data) {
    return (
      <Card className="m3-card">
        <CardContent className="flex flex-col items-center gap-3 p-16 text-center">
          <ShieldAlert className="size-10 text-md-on-surface-variant" aria-hidden="true" />
          <p className="md-title-medium">权限信息加载失败</p>
          <p className="md-body-medium text-md-on-surface-variant">
            请刷新页面重试；若持续出现请联系管理员。
          </p>
        </CardContent>
      </Card>
    );
  }

  if (data.isPermissionAdmin === false) {
    return (
      <Card className="m3-card">
        <CardContent className="flex flex-col items-center gap-3 p-16 text-center">
          <ShieldAlert className="size-10 text-md-on-surface-variant" aria-hidden="true" />
          <p className="md-title-medium">当前账号不是权限管理员，无法管理人员授权</p>
          <p className="md-body-medium text-md-on-surface-variant">
            人员授权仅对系统管理员与权限管理员开放。如需调整报告查看或编辑权限，请联系管理员开通。
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="m3-card">
      <CardHeader className="border-b border-md-outline-variant">
        <CardTitle className="md-title-medium">人员授权管理</CardTitle>
        <CardDescription className="md-body-small">
          两级权限单名单：仅查看=可浏览报告；编辑与分析=可编辑报告、触发重新分析，自动包含查看权。
          单产品授权只对所选产品组生效，全产品授权对全部产品组同时生效；单产品名单会显示全产品继承的成员。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <ProductAccessSection />
        <AllProductsSection />
        <UserLookupSection />
        <PermissionChangesCard />
      </CardContent>
    </Card>
  );
};

export default PermissionManager;
