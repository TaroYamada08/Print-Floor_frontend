import { useToast } from '../context/ToastContext';

export default function ConfirmModal({
  open,
  title = 'Please confirm',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  cancelToast = 'Action cancelled.',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const { showToast } = useToast();

  if (!open) return null;

  const dismiss = (toastMessage = cancelToast) => {
    if (busy) return;
    if (toastMessage) showToast(toastMessage);
    onCancel?.();
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={() => dismiss()}
    >
      <div
        className="modal confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <h2 id="confirm-modal-title">{title}</h2>
            {message ? <p>{message}</p> : null}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            disabled={busy}
            onClick={() => dismiss()}
          >
            ×
          </button>
        </div>
        <div className="modal-actions confirm-modal-actions">
          <button
            type="button"
            className="btn btn-quiet"
            disabled={busy}
            onClick={() => dismiss()}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            disabled={busy}
            onClick={() => onConfirm?.()}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
