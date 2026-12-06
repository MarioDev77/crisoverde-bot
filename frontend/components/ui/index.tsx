"use client";

import {
  createElement,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type FormEventHandler,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
  type ElementType,
} from "react";

type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
type ButtonSize = "default" | "compact";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "border border-transparent bg-criso-primary text-criso-primary-fg hover:bg-criso-primary-hover",
  secondary: "border border-criso-line bg-criso-surface text-criso-text hover:border-criso-accent hover:text-criso-link",
  quiet: "border border-transparent bg-transparent text-criso-muted hover:bg-criso-raised hover:text-criso-text",
  danger: "border border-transparent bg-criso-danger/10 text-criso-danger hover:bg-criso-danger/15",
};

export function Button({
  variant = "secondary",
  size = "default",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }) {
  const sizeClass = size === "compact" ? "min-h-[var(--ds-target-size)] px-3 py-2 text-sm" : "min-h-[var(--ds-target-size)] px-4 py-2.5 text-base";
  return (
    <button
      type={type}
      className={`inline-flex min-w-[var(--ds-target-size)] items-center justify-center gap-2 rounded-[var(--ds-radius-control)] font-body font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-criso-accent disabled:cursor-not-allowed disabled:opacity-50 ${sizeClass} ${buttonVariants[variant]} ${className}`}
      {...props}
    />
  );
}

export function Card({ as = "div", className = "", ...props }: HTMLAttributes<HTMLElement> & { as?: ElementType; onSubmit?: FormEventHandler<HTMLElement> }) {
  return createElement(as, {
    ...props,
    className: `rounded-[var(--ds-radius-card)] border border-criso-line bg-criso-panel shadow-[var(--ds-shadow-card)] ${className}`,
  });
}

const fieldClass = "w-full min-w-0 rounded-[var(--ds-radius-control)] border border-criso-line bg-criso-bg px-3 py-2.5 font-body text-base text-criso-text placeholder:text-criso-faint outline-none transition focus:border-criso-accent focus:ring-2 focus:ring-criso-accent/20 disabled:cursor-not-allowed disabled:opacity-60";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${fieldClass} ${className}`} {...props} />;
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${fieldClass} resize-y leading-relaxed ${className}`} {...props} />;
}

type BadgeVariant = "neutral" | "success" | "warning" | "danger";
const badgeVariants: Record<BadgeVariant, string> = {
  neutral: "bg-criso-raised text-criso-muted",
  success: "bg-criso-soft text-criso-link",
  warning: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  danger: "bg-criso-danger/10 text-criso-danger",
};

export function Badge({ variant = "neutral", className = "", ...props }: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return <span className={`inline-flex min-h-7 items-center rounded-full px-2.5 py-1 text-xs font-medium ${badgeVariants[variant]} ${className}`} {...props} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 px-5 py-10 text-center ${className}`}>
      {icon && <span className="mb-1 text-criso-accent" aria-hidden="true">{icon}</span>}
      <h2 className="font-body text-base font-semibold text-criso-text">{title}</h2>
      {description && <p className="max-w-md text-sm leading-relaxed text-criso-muted">{description}</p>}
      {action}
    </div>
  );
}

export function ProgressBar({ value, max = 100, label, className = "" }: { value: number; max?: number; label?: string; className?: string }) {
  const percent = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={className}>
      {label && <div className="mb-1.5 flex justify-between gap-3 text-xs text-criso-muted"><span>{label}</span><span>{Math.round(percent)}%</span></div>}
      <div role="progressbar" aria-label={label || "Progresso"} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(max, Math.max(0, value))} className="h-2 overflow-hidden rounded-full bg-criso-raised">
        <div className="h-full rounded-full bg-criso-accent transition-[width]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function Toast({ children, variant = "success", className = "" }: { children: ReactNode; variant?: "success" | "error" | "info"; className?: string }) {
  const role = variant === "error" ? "alert" : "status";
  const color = variant === "error" ? "border-criso-danger/30 bg-criso-danger/10 text-criso-danger" : variant === "success" ? "border-criso-accent/25 bg-criso-soft text-criso-text" : "border-criso-line bg-criso-panel text-criso-text";
  return <p role={role} className={`rounded-[var(--ds-radius-control)] border px-4 py-3 text-sm leading-relaxed ${color} ${className}`}>{children}</p>;
}

export function Tabs<T extends string>({
  label,
  value,
  items,
  onChange,
  className = "",
}: {
  label: string;
  value: T;
  items: Array<{ value: T; label: string; disabled?: boolean }>;
  onChange: (value: T) => void;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  function onKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % items.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    const candidate = items[next];
    if (candidate.disabled) return;
    onChange(candidate.value);
    refs.current[next]?.focus();
  }
  return (
    <div role="tablist" aria-label={label} className={`inline-flex flex-wrap gap-1 rounded-[var(--ds-radius-control)] bg-criso-raised p-1 ${className}`}>
      {items.map((item, index) => (
        <button key={item.value} ref={(node) => { refs.current[index] = node; }} type="button" role="tab" aria-selected={item.value === value} disabled={item.disabled} tabIndex={item.value === value ? 0 : -1} onClick={() => onChange(item.value)} onKeyDown={(event) => onKeyDown(event, index)} className={`min-h-[var(--ds-target-size)] rounded-[calc(var(--ds-radius-control) - 0.25rem)] px-3 py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-criso-accent ${item.value === value ? "bg-criso-surface text-criso-text shadow-sm" : "text-criso-muted hover:text-criso-text"}`}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  className = "",
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) { event.preventDefault(); dialogRef.current.focus(); return; }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialogRef.current)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} tabIndex={-1} className={`my-auto max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-[var(--ds-radius-panel)] border border-criso-line bg-criso-surface p-5 text-criso-text shadow-[var(--ds-shadow-modal)] focus:outline-none sm:p-6 ${className}`}>
        <h2 id={titleId} className="font-display text-xl font-semibold">{title}</h2>
        {description && <p id={descriptionId} className="mt-1.5 text-sm leading-relaxed text-criso-muted">{description}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
