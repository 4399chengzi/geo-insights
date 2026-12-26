import { Link, useNavigate } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';

const NotFound = () => {
  const navigate = useNavigate();

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  };

  return (
    <div className="m3-page flex min-h-screen items-center justify-center px-4 py-8">
      <div className="m3-card w-full max-w-[480px] p-8 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-md-primary-container text-md-on-primary-container">
          <Compass className="h-8 w-8" aria-hidden="true" />
        </div>
        <p className="mt-4 md-display-small tabular-nums text-md-primary">404</p>
        <h1 className="mt-2 md-title-large text-md-on-surface">页面不存在或已被移动</h1>
        <p className="mt-2 md-body-medium text-md-on-surface-variant">
          请检查链接是否正确，或返回应用首页继续浏览。
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Button asChild>
            <Link to="/">返回首页</Link>
          </Button>
          <Button type="button" variant="outline" onClick={goBack}>
            返回上一页
          </Button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
