import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]',
        secondary:
          'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]',
        outline: 'border-[var(--border-subtle)] bg-transparent text-[var(--ink-primary)]',
        none: 'border-transparent bg-[var(--badge-none-bg)] text-[var(--badge-none-fg)]',
        indexing: 'border-transparent bg-[var(--badge-indexing-bg)] text-[var(--badge-indexing-fg)]',
        ready: 'border-transparent bg-[var(--badge-ready-bg)] text-[var(--badge-ready-fg)]',
        failed: 'border-transparent bg-[var(--badge-failed-bg)] text-[var(--badge-failed-fg)]',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
