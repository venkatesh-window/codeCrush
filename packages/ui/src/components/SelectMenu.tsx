import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../utils/cn';

export interface SelectMenuOption {
  value: string;
  label: string;
  description?: string;
}

export interface SelectMenuProps {
  id?: string;
  label?: string;
  ariaLabel?: string;
  value: string;
  options: readonly SelectMenuOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  onChange: (value: string) => void;
}

export function SelectMenu({
  id,
  label,
  ariaLabel,
  value,
  options,
  placeholder = 'Select an option',
  disabled = false,
  className,
  onChange,
}: SelectMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const generatedId = React.useId();
  const buttonId = id ?? `select-menu-${generatedId}`;
  const listboxId = `${buttonId}-listbox`;

  const selectedOption = options.find((opt) => opt.value === value);

  React.useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    const idx = Math.max(
      0,
      options.findIndex((opt) => opt.value === value),
    );
    setActiveIndex(idx);
    setOpen((prev) => !prev);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev + 1) % Math.max(1, options.length));
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((prev) => (prev - 1 + options.length) % Math.max(1, options.length));
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (open && options[activeIndex]) {
        event.preventDefault();
        onChange(options[activeIndex].value);
        setOpen(false);
      }
    }
  };

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {label ? (
        <label
          htmlFor={buttonId}
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
        >
          {label}
        </label>
      ) : null}

      <button
        id={buttonId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        aria-label={ariaLabel ?? label ?? placeholder}
        disabled={disabled}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={cn(
          'flex min-h-11 w-full items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-left text-sm font-medium text-[var(--text-primary)] shadow-xs transition-colors',
          'hover:border-[var(--border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-[var(--text-muted)]')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-150',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel ?? label ?? placeholder}
          className="absolute z-50 mt-1.5 max-h-64 w-full overflow-auto rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-card)] p-1 shadow-[var(--shadow-float)]"
        >
          {options.map((opt, idx) => {
            const selected = opt.value === value;
            const highlighted = idx === activeIndex;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-sm transition-colors',
                  highlighted && 'bg-[var(--surface-elevated)]',
                  selected
                    ? 'font-bold text-[var(--action-primary-depth)] dark:text-[var(--action-primary)]'
                    : 'font-medium text-[var(--text-primary)]',
                )}
              >
                <div className="min-w-0">
                  <div className="truncate">{opt.label}</div>
                  {opt.description ? (
                    <div className="truncate text-xs text-[var(--text-muted)]">
                      {opt.description}
                    </div>
                  ) : null}
                </div>
                {selected ? (
                  <Check
                    className="h-4 w-4 shrink-0 text-[var(--action-primary)]"
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
