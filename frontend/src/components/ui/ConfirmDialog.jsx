export function ConfirmDialog({
    open,
    title = "Confirm action",
    message,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    variant = "danger",
    busy = false,
    onConfirm,
    onCancel
}) {
    if (!open) return null;

    return (
        <div className="qb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="qb-confirm-title">
            <div className="qb-modal">
                <div className="qb-modal-header">
                    <h2 id="qb-confirm-title">{title}</h2>
                </div>
                <p style={{ margin: 0, color: "#475569", fontSize: 14, lineHeight: 1.5 }}>{message}</p>
                <div className="qb-modal-footer">
                    <button
                        type="button"
                        className="qb-btn qb-btn-secondary"
                        disabled={busy}
                        onClick={onCancel}
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        className={`qb-btn ${variant === "danger" ? "qb-btn-danger" : "qb-btn-primary"}`}
                        disabled={busy}
                        onClick={onConfirm}
                    >
                        {busy ? "Processing..." : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
