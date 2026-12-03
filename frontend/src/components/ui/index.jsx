import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "./ConfirmDialog";
import { ToastProvider, useToast } from "./ToastContext";

export { ConfirmDialog, ToastProvider, useToast };
export const ConfirmationDialog = ConfirmDialog;
export const ToastNotification = ToastProvider;

export function Button({ variant = "primary", icon = false, className = "", children, ...props }) {
    return (
        <button
            className={`qb-btn qb-btn-${variant}${icon ? " qb-btn-icon" : ""} ${className}`.trim()}
            {...props}
        >
            {children}
        </button>
    );
}

export function PrimaryButton(props) {
    return <Button variant="primary" {...props} />;
}

export function SecondaryButton(props) {
    return <Button variant="secondary" {...props} />;
}

export function DangerButton(props) {
    return <Button variant="danger" {...props} />;
}

export function IconButton(props) {
    return <Button variant="secondary" icon {...props} />;
}

export function OutlineButton(props) {
    return <Button variant="outline" {...props} />;
}

export function Breadcrumbs({ items = [] }) {
    if (!items.length) return null;
    return (
        <nav className="qb-breadcrumbs" aria-label="Breadcrumb">
            {items.map((crumb, idx) => (
                <span key={`${crumb.label}-${idx}`}>
                    {idx > 0 && " / "}
                    {crumb.to ? <Link to={crumb.to}>{crumb.label}</Link> : <span>{crumb.label}</span>}
                </span>
            ))}
        </nav>
    );
}

export function SearchableSelect({
    options = [],
    value = "",
    onChange,
    placeholder = "Search or select...",
    emptyLabel = "No matching options",
    required = false,
    ariaLabel = "Select option"
}) {
    const [query, setQuery] = useState("");
    const filtered = useMemo(() => {
        const term = query.trim().toLowerCase();
        if (!term) return options;
        return options.filter((opt) =>
            String(opt.label || "").toLowerCase().includes(term) ||
            String(opt.sublabel || "").toLowerCase().includes(term)
        );
    }, [options, query]);

    return (
        <div className="qb-searchable-select">
            <input
                type="search"
                className="qb-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                aria-label={`${ariaLabel} filter`}
            />
            <select
                className="qb-select"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                required={required}
                aria-label={ariaLabel}
            >
                <option value="">{filtered.length === 0 ? emptyLabel : "Select an option..."}</option>
                {filtered.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                        {opt.sublabel ? `${opt.label} (${opt.sublabel})` : opt.label}
                    </option>
                ))}
            </select>
        </div>
    );
}

export function PageHeader({ title, subtitle, breadcrumbs = [], actions }) {
    return (
        <header className="qb-page-header">
            <div>
                {breadcrumbs.length > 0 && (
                    <nav className="qb-breadcrumbs" aria-label="Breadcrumb">
                        {breadcrumbs.map((crumb, idx) => (
                            <span key={`${crumb.label}-${idx}`}>
                                {idx > 0 && " / "}
                                {crumb.to ? <Link to={crumb.to}>{crumb.label}</Link> : <span>{crumb.label}</span>}
                            </span>
                        ))}
                    </nav>
                )}
                <h1 className="qb-page-title">{title}</h1>
                {subtitle && <p className="qb-page-subtitle">{subtitle}</p>}
            </div>
            {actions && <div className="qb-page-actions">{actions}</div>}
        </header>
    );
}

export function KpiCard({ label, value, note, icon }) {
    return (
        <article className="qb-kpi-card">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span className="qb-kpi-label">{label}</span>
                {icon && <span style={{ color: "var(--qb-text-secondary)" }} aria-hidden="true">{icon}</span>}
            </div>
            <strong className="qb-kpi-value">{value}</strong>
            {note && <small className="qb-kpi-note">{note}</small>}
        </article>
    );
}

export const DashboardMetricCard = KpiCard;

const STATUS_TONE = {
    active: "success",
    available: "success",
    approved: "success",
    delivered: "success",
    paid: "success",
    completed: "success",
    resolved: "success",
    low: "success",
    confirmed: "info",
    assigned: "info",
    pickedup: "info",
    intransit: "info",
    dispatched: "info",
    issued: "info",
    planned: "info",
    open: "info",
    draft: "neutral",
    pending: "warning",
    partiallypaid: "warning",
    scheduled: "warning",
    medium: "warning",
    high: "warning",
    expiringsoon: "warning",
    rejected: "danger",
    cancelled: "danger",
    expired: "danger",
    overdue: "danger",
    critical: "danger",
    inactive: "danger",
    maintenance: "warning",
    onleave: "warning"
};

export function StatusBadge({ status }) {
    const key = String(status || "unknown").toLowerCase().replace(/[^a-z0-9]/g, "");
    const tone = STATUS_TONE[key] || "neutral";
    return <span className={`qb-badge qb-badge-${tone}`}>{status || "Unknown"}</span>;
}

export function FormField({ label, required = false, error = "", hint = "", children }) {
    return (
        <label className="qb-field">
            <span>
                {label}
                {required && <span className="qb-field-req" aria-hidden="true">*</span>}
            </span>
            {children}
            {error && <span className="qb-field-error" role="alert">{error}</span>}
            {!error && hint && <span className="qb-field-hint">{hint}</span>}
        </label>
    );
}

export function SearchInput({ value, onChange, placeholder = "Search...", ariaLabel = "Search" }) {
    return (
        <input
            type="search"
            className="qb-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={ariaLabel}
        />
    );
}

export function Modal({ open, title, onClose, children, footer }) {
    if (!open) return null;
    return (
        <div className="qb-modal-backdrop" role="dialog" aria-modal="true">
            <div className="qb-modal">
                <div className="qb-modal-header">
                    <h2>{title}</h2>
                    <button type="button" className="qb-btn qb-btn-secondary qb-btn-icon" aria-label="Close" onClick={onClose}>
                        ×
                    </button>
                </div>
                <div>{children}</div>
                {footer && <div className="qb-modal-footer">{footer}</div>}
            </div>
        </div>
    );
}

export function Pagination({ page, totalPages, totalItems, onPageChange }) {
    if (totalPages <= 1) return null;
    return (
        <div className="qb-pagination">
            <span>Page {page} of {totalPages} ({totalItems} records)</span>
            <div style={{ display: "flex", gap: 8 }}>
                <Button variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
                    Previous
                </Button>
                <Button variant="secondary" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
                    Next
                </Button>
            </div>
        </div>
    );
}

export function EmptyState({ title = "No records found", description = "Try adjusting your filters or create a new record.", action }) {
    return (
        <div className="qb-empty">
            <strong>{title}</strong>
            <p style={{ margin: "4px 0 0", fontSize: 13 }}>{description}</p>
            {action && <div style={{ marginTop: 12 }}>{action}</div>}
        </div>
    );
}

export function LoadingSkeleton({ rows = 3 }) {
    return (
        <div className="qb-card" style={{ display: "grid", gap: 10 }}>
            {Array.from({ length: rows }).map((_, idx) => (
                <div key={idx} className="qb-skeleton" style={{ width: idx % 2 === 0 ? "100%" : "82%" }} />
            ))}
        </div>
    );
}

export function ErrorState({ message, onRetry }) {
    return (
        <div className="qb-error-box" role="alert">
            <span>{message || "An unexpected error occurred."}</span>
            {onRetry && (
                <Button variant="secondary" onClick={onRetry}>
                    Retry
                </Button>
            )}
        </div>
    );
}

export function Tabs({ tabs, activeId, onChange }) {
    return (
        <nav className="qb-tabs" aria-label="Section tabs">
            {tabs.map((tab) => (
                <button
                    key={tab.id}
                    type="button"
                    className={`qb-tab${activeId === tab.id ? " active" : ""}`}
                    onClick={() => onChange(tab.id)}
                >
                    {tab.label}
                </button>
            ))}
        </nav>
    );
}

export function Tooltip({ text, children }) {
    return (
        <span className="qb-tooltip-wrap" title={text}>
            {children}
        </span>
    );
}

export function DataTable({ columns, rows, emptyTitle, emptyDescription, keyField = "id" }) {
    if (!rows || rows.length === 0) {
        return <EmptyState title={emptyTitle} description={emptyDescription} />;
    }

    return (
        <div className="qb-table-wrap">
            <table className="qb-table">
                <thead>
                    <tr>
                        {columns.map((col) => (
                            <th key={col.key}>{col.header}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, idx) => (
                        <tr key={row[keyField] ?? idx}>
                            {columns.map((col) => (
                                <td key={col.key}>
                                    {col.render ? col.render(row) : row[col.key]}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
