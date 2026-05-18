import type { ReactNode } from 'react';
import clsx from 'clsx';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'sale' | 'organic' | 'local';
}) {
  const cls = {
    neutral: 'bg-surface-muted text-surface-fg',
    sale: 'bg-accent text-accent-fg',
    organic: 'bg-primary text-primary-fg',
    local: 'border border-primary text-primary',
  }[tone];
  return (
    <span className={clsx('inline-block text-xs font-medium px-2 py-0.5 rounded-full', cls)}>
      {children}
    </span>
  );
}
