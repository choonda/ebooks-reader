'use client';

import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
}

interface CustomSelectProps<T extends string = string> {
  id?: string;
  value: T;
  onValueChange: (value: T) => void;
  options: Array<SelectOption<T>>;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: 'sm' | 'default';
  className?: string;
  menuClassName?: string;
}

export function CustomSelect<T extends string = string>({
  id,
  value,
  onValueChange,
  options,
  ariaLabel,
  placeholder,
  disabled = false,
  size = 'default',
  className,
  menuClassName,
}: CustomSelectProps<T>) {
  const [open, setOpen] = React.useState(false);
  const [alignRight, setAlignRight] = React.useState(false);
  const [highlightedIndex, setHighlightedIndex] = React.useState<number>(-1);

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const listboxId = React.useId();

  const selectedOption = options.find((opt) => opt.value === value);
  const selectedIndex = options.findIndex((opt) => opt.value === value);

  const openMenu = React.useCallback(() => {
    if (disabled) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceRight = window.innerWidth - rect.left;
      setAlignRight(spaceRight < 200 && rect.right > 200);
    }
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }, [disabled, selectedIndex]);

  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          options.length === 0 ? -1 : (prev + 1) % options.length
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          options.length === 0 ? -1 : (prev - 1 + options.length) % options.length
        );
      } else if ((e.key === 'Enter' || e.key === ' ') && highlightedIndex >= 0) {
        e.preventDefault();
        const opt = options[highlightedIndex];
        if (opt) {
          onValueChange(opt.value);
        }
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, options, highlightedIndex, onValueChange]);

  return (
    <div ref={containerRef} className={cn('relative min-w-0', className)}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        className={cn(
          'flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-left font-medium text-[var(--ink-primary)] shadow-xs transition-colors',
          'hover:border-[var(--accent-primary)]/45 hover:bg-[var(--bg-surface)]/70',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg-canvas)]',
          'disabled:cursor-not-allowed disabled:opacity-50',
          open && 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/20',
          size === 'sm'
            ? 'h-9 px-3 text-xs sm:text-xs'
            : 'h-10 px-3.5 text-sm',
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-[var(--ink-secondary)]')}>
          {selectedOption?.label ?? placeholder ?? ''}
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-[var(--ink-secondary)] transition-transform duration-150',
            open && 'rotate-180 text-[var(--accent-primary)]'
          )}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            'absolute top-[calc(100%+6px)] z-50 max-h-64 min-w-full w-max max-w-[min(18rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 shadow-xl',
            alignRight ? 'right-0' : 'left-0',
            menuClassName
          )}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIndex;
            return (
              <li
                key={opt.value || '__empty__'}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => {
                  onValueChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors sm:min-h-9 sm:text-xs',
                  isSelected
                    ? 'bg-[var(--accent-primary)]/12 font-semibold text-[var(--accent-primary)]'
                    : isHighlighted
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]'
                )}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <Check className="size-3.5 shrink-0 text-[var(--accent-primary)]" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
