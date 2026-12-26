import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@client/src/components/ui/popover';

interface MetricCardProps {
  no: string;
  title: string;
  caliber: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export const MetricCard = ({
  no,
  title,
  caliber,
  right,
  children,
  className,
  bodyClassName,
}: MetricCardProps) => (
  <section
    data-ai-section-type="card-stat"
    className={`m3-card flex flex-col p-4 ${className ?? ''}`}
  >
    <header className="flex shrink-0 items-center gap-2 pb-3">
      <span className="md-label-medium flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-md-primary-container px-2 text-md-on-primary-container">
        {no}
      </span>
      <h3 className="md-title-medium min-w-0 text-md-on-surface">{title}</h3>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`口径说明：${title}`}
            className="shrink-0 text-md-on-surface-variant transition-colors hover:text-md-primary"
          >
            <Info size={16} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          className="max-w-80 md-body-small text-md-on-surface-variant"
        >
          {caliber}
        </PopoverContent>
      </Popover>
      <div className="ml-auto flex shrink-0 items-center gap-2">{right}</div>
    </header>
    <div className={`flex-1 ${bodyClassName ?? ''}`}>{children}</div>
  </section>
);
