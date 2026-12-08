'use client';

import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './primitives';

interface DialogProps {
  title: ReactNode;
  role?: 'dialog' | 'alertdialog';
  onClose: () => void;
  children: ReactNode;
  size?: 'compact' | 'regular' | 'sheet' | 'drawer';
  initialFocus?: RefObject<HTMLElement | null>;
  dismissible?: boolean;
}

/** Mount only while open. Native modality makes background controls inert and handles Tab. */
export function Dialog({ title, role, children, onClose, size = 'regular', initialFocus, dismissible = true }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const outside = useRef(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    initialFocus?.current?.focus();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [initialFocus]);

  function onBackdrop(event: React.PointerEvent<HTMLDialogElement> | React.MouseEvent<HTMLDialogElement>) {
    if (event.target !== event.currentTarget) return false;
    const rect = event.currentTarget.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }

  return <dialog role={role} ref={ref} aria-labelledby={titleId} data-size={size} className="portal-dialog"
    onCancel={(event) => { event.preventDefault(); if (dismissible) onClose(); }}
    onPointerDown={(event) => { outside.current = onBackdrop(event); }}
    onClick={(event) => { if (dismissible && outside.current && onBackdrop(event)) onClose(); }}>
    <header className="mb-4 flex items-center justify-between gap-3">
      <h2 id={titleId} className="text-card font-extrabold">{title}</h2>
      <IconButton label="بستن" onClick={onClose} disabled={!dismissible}><X aria-hidden="true" size={18} /></IconButton>
    </header>
    {children}
  </dialog>;
}
