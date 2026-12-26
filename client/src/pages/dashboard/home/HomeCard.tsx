import type { FC, ReactNode } from 'react';

interface HomeCardProps {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}

const HomeCard: FC<HomeCardProps> = ({ title, right, children, className }) => (
  <section
    data-ai-section-type="card-stat"
    className={`m3-card p-4 ${className ?? ''}`}
  >
    {(title || right) && (
      <header className="mb-3 flex items-center gap-2">
        {title && (
          <h3 className="md-title-medium min-w-0 text-md-on-surface">{title}</h3>
        )}
        <div className="ml-auto flex items-center gap-2">{right}</div>
      </header>
    )}
    {children}
  </section>
);

export default HomeCard;
