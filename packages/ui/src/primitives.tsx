import { useId } from 'react';
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { CircleAlert, Inbox, Loader2 } from 'lucide-react';
import { formatToman } from '@homental/shared';

const buttons = { primary: 'btn-primary', secondary: 'btn-ghost', accent: 'btn-gold' } as const;
type NativeButton = ButtonHTMLAttributes<HTMLButtonElement>;
interface ButtonProps extends NativeButton {
  variant?: keyof typeof buttons;
  loading?: boolean;
}
export function Button({ variant = 'primary', loading, disabled, type = 'button', children, className = '', ...props }: ButtonProps) {
  return <button {...props} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
    className={`${buttons[variant]} ${className}`}>
    {loading && <LoadingSpinner />}{children}
  </button>;
}

export function IconButton({ label, children, className = '', ...props }: NativeButton & { label: string }) {
  return <button type="button" {...props} aria-label={label} className={`btn-icon ${className}`}>{children}</button>;
}

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`grid min-w-0 gap-1 text-small font-bold text-secondary ${className}`}>{label}{children}</label>;
}

export function Checkbox({ label, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string }) {
  return <label className="check-field"><input {...props} type="checkbox" />{label}</label>;
}

export function Switch({ checked, label, description, className = '', ...props }: NativeButton & { checked: boolean; label: string; description?: string }) {
  const descriptionId = useId();
  return <button {...props} type="button" role="switch" aria-checked={checked} aria-label={label}
    aria-describedby={description ? descriptionId : undefined} className={`switch-control ${className}`}>
    <span><span className="block text-small font-bold">{label}</span>
      {description && <span id={descriptionId} className="block text-caption text-muted">{description}</span>}</span>
    <span aria-hidden="true" className="switch-track"><span className="switch-thumb" /></span>
  </button>;
}

export function LoadingSpinner() {
  return <Loader2 size={18} aria-hidden="true" className="shrink-0 animate-spin" />;
}

const badgeColors = {
  neutral: 'bg-slate-100 text-secondary', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger', info: 'bg-info-soft text-info', offline: 'bg-offline-soft text-offline',
};
export function StatusBadge({ tone = 'neutral', className = '', ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof badgeColors }) {
  return <span {...props} className={`status-badge ${badgeColors[tone]} ${className}`} />;
}

export function Feedback({ kind, children, action }: { kind: 'loading' | 'empty' | 'error'; children: ReactNode; action?: ReactNode }) {
  return <div role={kind === 'error' ? 'alert' : 'status'} className="card flex flex-wrap items-center justify-center gap-3 text-small text-secondary">
    {kind === 'loading' ? <LoadingSpinner /> : kind === 'empty' ? <Inbox size={19} aria-hidden="true" /> : <CircleAlert size={19} aria-hidden="true" className="text-danger" />}
    <span>{children}</span>{action}
  </div>;
}

export function InlineAlert({ children, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p {...props} role="alert" className="rounded-input bg-danger-soft p-3 text-small font-bold text-danger">{children}</p>;
}

export function SectionHeader({ id, children, aside }: { id: string; children: ReactNode; aside?: ReactNode }) {
  return <header className="flex flex-wrap items-baseline justify-between gap-2">
    <h2 id={id} className="text-section font-extrabold text-heading">{children}</h2>{aside}
  </header>;
}

export function MoneyDisplay({ value, style = 'full', sign = '' }: {
  value: string | number; style?: 'full' | 'compact'; sign?: '' | '+ ' | '− ';
}) {
  const [number, ...unit] = formatToman(value, style).split(' ');
  return <bdi dir="rtl" className="money-value"><bdi dir="ltr">{sign}{number}</bdi>{unit.length > 0 && ' ' + unit.join(' ')}</bdi>;
}
