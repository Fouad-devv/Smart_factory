import { cn } from '../../lib/cn';
import { statusConfig } from '../../lib/unitHelpers';

interface Props {
  status: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function StatusPill({ status, className, size = 'sm' }: Props) {
  const cfg = statusConfig(status);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-semibold rounded-full border',
        size === 'sm' ? 'text-xs px-2.5 py-1' : 'text-sm px-3 py-1',
        cfg.pill,
        className
      )}
    >
      <span className={cn('w-1.5 h-1.5 rounded-full', cfg.dot)} />
      {cfg.label}
    </span>
  );
}
