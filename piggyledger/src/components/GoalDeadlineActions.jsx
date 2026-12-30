import { useState } from "react";
import { isGoalOverdue, isValidGoalDate, simulateSavings, currency, shortDate, todayISO } from "../finance";
import { Field, Modal } from "./Common";

function GoalDeadlineActions({ goal, onExtend, onCloseGoal, disabled = false, canManage = true }) {
  const [isOpen, setIsOpen] = useState(false);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [date, setDate] = useState("");
  const [minimumDate] = useState(todayISO());
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  if (!isGoalOverdue(goal)) return null;

  const projection = date ? simulateSavings({
    currentSaved: goal.savedAmount,
    goalAmount: goal.goal,
    weeklyContribution: 0,
    targetDate: date,
  }) : null;

  const extend = (event) => {
    event.preventDefault();
    if (!isValidGoalDate(date)) {
      setError("Choose today or a future date to extend this goal.");
      return;
    }
    const result = onExtend(goal.id, date);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setIsOpen(false);
    setError("");
  };

  const closeGoal = () => {
    if (!reason.trim()) {
      setError("A reason note is required for every simulated withdrawal.");
      return;
    }
    const result = onCloseGoal(goal, reason.trim());
    if (result?.error) {
      setError(result.error);
      return;
    }
    setReasonOpen(false);
    setError("");
    setReason("");
  };

  return (
    <>
      <section className="deadline-banner" aria-label="Deadline passed">
        <div>
          <strong>Deadline Passed</strong>
          <span>This goal is still short of its target. Choose a next step that works for you.</span>
        </div>
        <div className="deadline-actions">
          {canManage ? (
            <button type="button" className="demo-secondary" onClick={() => {
              setDate("");
              setIsOpen(true);
            }} disabled={disabled}>Extend deadline</button>
          ) : <span className="approval-wait">Admin-only control · a designated admin can edit this deadline</span>}
          <button type="button" className="danger-button" onClick={() => { setReason(""); setError(""); setReasonOpen(true); }} disabled={disabled || goal.savedAmount <= 0}>
            {goal.type === "Community / Cause" ? "Request Withdraw & Close" : "Withdraw & Close Goal"}
          </button>
        </div>
      </section>
      {isOpen && (
        <Modal title={`Extend ${goal.name}`} onClose={() => setIsOpen(false)}>
          <form onSubmit={extend} className="deadline-form">
            <p>Pick a new date. Piggy estimates the pace needed to reach the remaining amount by then.</p>
            <Field label="New target date" type="date" min={minimumDate} value={date} onChange={(event) => setDate(event.target.value)} />
            {projection && (
              <p className="deadline-estimate">
                {projection.requiredWeekly === null
                  ? "That date leaves no time for a weekly saving estimate."
                  : <>Required weekly saving: <strong>{currency(projection.requiredWeekly)}</strong></>} through {shortDate(date)}.
              </p>
            )}
            {error && <p className="dashboard-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="demo-secondary" onClick={() => setIsOpen(false)}>Cancel</button>
              <button type="submit" className="demo-primary">Save new deadline</button>
            </div>
          </form>
        </Modal>
      )}
      {reasonOpen && (
        <Modal title="Withdraw & Close Goal" onClose={() => setReasonOpen(false)}>
          <p>{goal.type === "Community / Cause"
            ? "A reason and two distinct designated admin approvals are required. This is a request only; no real funds move."
            : "A reason is required. Group goals will enter the relevant approval queue; no real funds move."}</p>
          <Field label="Reason / note" value={reason} onChange={(event) => setReason(event.target.value)} />
          {error && <p className="dashboard-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="demo-secondary" onClick={() => { setReasonOpen(false); setError(""); }}>Cancel</button>
            <button type="button" className="demo-primary" onClick={closeGoal}>Continue</button>
          </div>
        </Modal>
      )}
    </>
  );
}

export default GoalDeadlineActions;
