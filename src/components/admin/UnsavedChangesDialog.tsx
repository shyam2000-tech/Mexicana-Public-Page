import { useEffect } from 'react';
import { ConfirmationDialog } from './ConfirmationDialog';

/**
 * Registers browser beforeunload warning when a form has unsaved edits.
 */
export function useUnsavedChangesWarning(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);
}

interface UnsavedChangesDialogProps {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
}

export function UnsavedChangesDialog({
  open,
  onStay,
  onLeave,
}: UnsavedChangesDialogProps) {
  return (
    <ConfirmationDialog
      open={open}
      title="Discard unsaved changes?"
      description="You have unsaved edits in this form. If you leave now, those changes will be lost."
      confirmLabel="Leave without saving"
      cancelLabel="Stay on page"
      destructive
      onConfirm={onLeave}
      onCancel={onStay}
    />
  );
}
