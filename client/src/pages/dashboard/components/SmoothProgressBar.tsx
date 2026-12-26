import { useEffect, useLayoutEffect, useRef, useState, type FC } from 'react';
import { useDashboardProgress } from '@client/src/pages/dashboard/progress';

const FADE_OUT_MS = 1000;
const FILL_MS = 600;

const SmoothProgressBar: FC = () => {
  const { sessionId, ratio, active } = useDashboardProgress();
  const fillRef = useRef<HTMLElement>(null);
  const sessionRef = useRef(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (active) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), FADE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  useLayoutEffect(() => {
    const fill = fillRef.current;
    if (!fill) return;
    if (sessionRef.current !== sessionId) {
      sessionRef.current = sessionId;
      fill.style.transition = 'none';
      fill.style.transform = 'translateX(-100%)';
      void fill.offsetWidth;
      fill.style.transition = '';
    }
    fill.style.transform = `translateX(${((ratio - 1) * 100).toFixed(2)}%)`;
  }, [ratio, sessionId, visible]);

  if (!visible) return null;

  return (
    <div
      className="smooth-progress fixed inset-x-0 top-0 z-50 h-[3px] bg-md-outline-variant transition-opacity duration-300"
      style={{ opacity: active ? 1 : 0, transitionDelay: active ? '0ms' : `${FILL_MS}ms` }}
      role="progressbar"
      aria-label="数据加载进度"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
    >
      <i ref={fillRef} className="bg-md-primary" />
    </div>
  );
};

export default SmoothProgressBar;
