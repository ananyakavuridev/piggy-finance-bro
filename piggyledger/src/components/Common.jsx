import { cloneElement, isValidElement, useEffect, useId, useRef } from "react";
import { currency } from "../finance";
import "./Common.css";

export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <header className="piggy-page-header">
      <div>
        {eyebrow && <p className="piggy-eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="piggy-page-description">{description}</p>}
      </div>
      {action && <div className="piggy-page-action">{action}</div>}
    </header>
  );
}

export function StatCard({ label, value, note, icon, className = "" }) {
  return (
    <article className={`piggy-stat-card ${className}`}>
      {icon && <span className="piggy-stat-icon" aria-hidden="true">{icon}</span>}
      <p className="piggy-stat-label">{label}</p>
      <strong className="piggy-stat-value">{value}</strong>
      {note && <span className="piggy-stat-note">{note}</span>}
    </article>
  );
}

export function ProgressBar({ value, label = "Savings progress" }) {
  const percent = Math.min(100, Math.max(0, Number(value) || 0));
  return (
    <div className="piggy-progress">
      <div
        className="piggy-progress-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow={Math.round(percent)}
      >
        <span className="piggy-progress-value" style={{ width: `${percent}%` }} />
      </div>
      <span className="piggy-progress-caption">{Math.round(percent)}%</span>
    </div>
  );
}

export function EmptyState({ icon = "🌱", title, children, action }) {
  return (
    <section className="piggy-empty-state">
      <span className="piggy-empty-icon" aria-hidden="true">{icon}</span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action && <div className="piggy-empty-action">{action}</div>}
    </section>
  );
}

export function Modal({ title, children, onClose, className = "" }) {
  const titleId = useId();
  const modalRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    const previouslyFocused = document.activeElement;
    window.addEventListener("keydown", handleKeyDown);
    modalRef.current?.querySelector("button, input, select, textarea")?.focus();

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="piggy-modal-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        ref={modalRef}
        className={`piggy-modal-card ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="piggy-modal-heading">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="piggy-icon-button" onClick={onClose} aria-label="Close dialog">
            ×
          </button>
        </div>
        <div className="piggy-modal-body">{children}</div>
      </section>
    </div>
  );
}

export function TransactionRow({ transaction, goalName = null }) {
  const amount = Number(transaction.amount) || 0;
  const formattedAmount = currency(amount);
  const isOutflow = transaction.type === "withdraw";
  const icon = transaction.type === "fund" ? "＋" : isOutflow ? "↗" : "↘";
  const timestamp = transaction.timestamp ? new Date(transaction.timestamp) : null;

  return (
    <article className="piggy-transaction-row">
      <div className={`piggy-transaction-icon piggy-transaction-${transaction.type}`} aria-hidden="true">
        {icon}
      </div>
      <div className="piggy-transaction-details">
        <strong>{transaction.description || "Simulated transaction"}</strong>
        <span>
          {transaction.user || "Demo user"}
          {goalName ? ` · ${goalName}` : ""}
          {timestamp && !Number.isNaN(timestamp.getTime())
            ? ` · ${timestamp.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
            : ""}
        </span>
        {transaction.reason && <span>Reason: {transaction.reason}</span>}
        {transaction.reviewFlag && (
          <strong className="piggy-review-flag" title={transaction.reviewFlag.message}>
            {transaction.reviewFlag.label || "Review Flag"}
          </strong>
        )}
        <small>Simulated Demo</small>
      </div>
      <strong className={`piggy-transaction-amount ${isOutflow ? "piggy-amount-out" : ""}`}>
        {isOutflow ? "−" : "+"}{formattedAmount}
      </strong>
    </article>
  );
}

export function Field({ label, id, className = "", children, ...props }) {
  const generatedId = useId();
  const fieldId = id || generatedId;

  return (
    <label className={`piggy-field ${className}`} htmlFor={fieldId}>
      <span>{label}</span>
      {children
        ? (isValidElement(children) ? cloneElement(children, { id: fieldId }) : children)
        : <input id={fieldId} {...props} />}
    </label>
  );
}
