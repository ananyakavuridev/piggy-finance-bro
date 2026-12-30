import { useState } from "react";
import "./Dashboard.css";
import { currency, DEMO_TRANSACTION_CAP, goalProgress } from "./finance";
import { validateDemoTransaction } from "./demoStore";
import EvolvingPiggy from "./components/EvolvingPiggy";
import { Field, ProgressBar, TransactionRow } from "./components/Common";
import GoalDeadlineActions from "./components/GoalDeadlineActions";

function Dashboard({
  state,
  goal,
  role,
  onDeposit,
  onWithdraw,
  onOpenPassbook,
  onExtendDeadline,
  onCloseGoal,
  onGenerateInvite,
  onRevokeInvite,
  onUpdateCommunityDocument,
  onVerifyCommunity,
  onUpdateCommunityPolicy,
  onRemoveCommunityMember,
  canManageCommunity = true,
  celebrationKey,
}) {
  const [depositAmount, setDepositAmount] = useState("");
  const [depositReason, setDepositReason] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [error, setError] = useState("");
  const [reaction, setReaction] = useState(null);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [communityInviteRole, setCommunityInviteRole] = useState("member");
  const [generatedInvite, setGeneratedInvite] = useState("");
  const [requestError, setRequestError] = useState("");
  const [communityError, setCommunityError] = useState("");
  const progress = goalProgress(goal);
  const goalTransactions = state.transactions.slice().reverse().filter((item) => item.goalId === goal.id).slice(0, 5);
  const verificationDocuments = goal.community?.verificationDocuments || [];
  const hasVerifiedDocuments = verificationDocuments.length === 3 &&
    verificationDocuments.every((document) => document.checked && document.filename);
  const communityVerified = goal.community?.verificationStatus === "Simulated Verified" && hasVerifiedDocuments;

  const deposit = (event) => {
    event.preventDefault();
    const amount = Number(depositAmount);
    const validation = validateDemoTransaction(state, { type: "deposit", amount, goalId: goal.id, reason: depositReason });
    if (!validation.valid) {
      setError(validation.error);
      return;
    }
    setIsProcessing(true);
    const result = onDeposit(goal.id, amount, depositReason);
    window.setTimeout(() => setIsProcessing(false), 350);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setReaction(amount >= goal.goal * 0.1 ? "That was a big coin drop. Piggy noticed!" : "A little coin added. The goal just got warmer.");
    setDepositAmount("");
    setDepositReason("");
    setError("");
  };

  const withdraw = (event) => {
    event.preventDefault();
    const amount = Number(withdrawAmount);
    const validation = validateDemoTransaction(state, { type: "withdraw", amount, goalId: goal.id, reason: withdrawReason });
    if (!validation.valid) {
      setError(validation.error);
      return;
    }
    setIsProcessing(true);
    const result = onWithdraw(goal.id, amount, withdrawReason);
    window.setTimeout(() => setIsProcessing(false), 350);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setReaction(result?.pending
      ? goal.type === "Community / Cause"
        ? "Your disbursement request is waiting for two distinct designated admin votes."
        : goal.type === "Friends"
          ? "Your withdrawal request is waiting for the required member majority."
          : "Your withdrawal request is waiting for the Parent."
      : "The coins are back in the simulated wallet.");
    setWithdrawAmount("");
    setWithdrawReason("");
    setError("");
  };

  return (
    <div className="dashboard-grid">
      <GoalDeadlineActions
        goal={goal}
        onExtend={onExtendDeadline}
        onCloseGoal={onCloseGoal}
        disabled={isProcessing}
        canManage={goal.type !== "Community / Cause" || canManageCommunity}
      />
      <section className="goal-summary">
        {goal.closed && <p className="goal-closed-banner">This goal is closed. Its ledger remains visible as Simulated Demo history.</p>}
        <div className="goal-summary-heading">
          <div>
            <p>{goal.type} savings goal</p>
            <h2>{goal.name}</h2>
          </div>
          <span className="goal-role">{role} role</span>
        </div>
        <strong className="goal-total">{currency(goal.savedAmount)} <span>of {currency(goal.goal)}</span></strong>
        <ProgressBar value={progress} label={`${goal.name} progress`} />

        <div className="goal-actions">
          <form onSubmit={deposit}>
            <h3>Add a contribution</h3>
            <p className="transaction-actor">Contributor: {state.profile.name} · Simulated Demo</p>
            <Field label="Simulated amount (₹)" type="number" min="1" step="1" value={depositAmount} onChange={(event) => setDepositAmount(event.target.value)} />
            {Number(depositAmount) > DEMO_TRANSACTION_CAP && (
              <Field label="Required reason for high-value deposit · Simulated Demo" value={depositReason} onChange={(event) => setDepositReason(event.target.value)} />
            )}
            <button type="submit" className="action-primary" disabled={isProcessing || goal.closed}>{isProcessing ? "Processing…" : "Feed Piggy"}</button>
          </form>

          <form onSubmit={withdraw}>
            <h3>Withdraw from goal</h3>
            <p className="transaction-actor">Requester: {state.profile.name} · Simulated Demo</p>
            <Field label="Simulated amount (₹)" type="number" min="1" step="1" value={withdrawAmount} onChange={(event) => setWithdrawAmount(event.target.value)} />
            <Field label="Mandatory reason note · Simulated Demo" value={withdrawReason} onChange={(event) => setWithdrawReason(event.target.value)} />
            <button type="submit" className="action-secondary" disabled={isProcessing || goal.closed || (goal.type === "Community / Cause" && !communityVerified)}>
              {goal.type === "Community / Cause"
                  ? communityVerified ? "Request disbursement" : "Pending Verification · Withdrawals locked"
                  : goal.type === "Friends" || goal.type === "Family"
                    ? "Request group approval"
                    : "Request withdrawal approval"}
            </button>
          </form>
        </div>
        {error && <p className="dashboard-error" role="alert">{error}</p>}
      </section>

      {goal.type === "Community / Cause" && (
        <section className="trust-status-card">
          <div><span>Verification status · Simulated Demo</span><strong>{goal.community?.verificationStatus || "Pending Review"}</strong></div>
          <div><span>Multi-admin control</span><strong>{goal.community?.admins?.length || 0} designated admins · 2 approvals required</strong></div>
          <div><span>Ledger protocol</span><strong>Append-only immutable demo log</strong></div>
          <div><span>Contributors</span><strong>{new Set(state.transactions.filter((item) => item.goalId === goal.id && item.type === "deposit").map((item) => item.user)).size}</strong></div>
          <div className="community-policy-control">
            <span>Surplus / deadline policy · Simulated Demo</span>
            {canManageCommunity ? (
              <select value={goal.community?.surplusPolicy || "Refund to wallet"} onChange={(event) => {
                const result = onUpdateCommunityPolicy(goal.id, event.target.value);
                setCommunityError(result?.error || "");
              }}>
                <option>Refund to wallet</option>
                <option>Extend deadline</option>
                <option>Transfer to backup cause</option>
              </select>
            ) : (
              <>
                <strong>{goal.community?.surplusPolicy || "Refund to wallet"}</strong>
                <small>Admin-only control</small>
              </>
            )}
          </div>
          {communityError && <p className="dashboard-error" role="alert">{communityError}</p>}
        </section>
      )}
      {goal.type === "Community / Cause" && (
        <section className="verification-panel">
          <div>
            <h3>Simulated Verification Documents</h3>
            <p>Only filenames and check states are stored locally. No document contents are uploaded or treated as real KYC.</p>
          </div>
          {verificationDocuments.map((document) => (
            <label className="verification-document" key={document.id}>
              <span>{document.label}</span>
              <input
                type="file"
                aria-label={`${document.label} filename`}
                disabled={!canManageCommunity}
                onChange={(event) => {
                  const result = onUpdateCommunityDocument(goal.id, document.id, {
                    filename: event.target.files?.[0]?.name || "",
                    checked: false,
                  });
                  setCommunityError(result?.error || "");
                }}
              />
              <small>{document.filename || "No filename selected"}</small>
              <input
                type="checkbox"
                aria-label={`${document.label} checked for this demo`}
                checked={Boolean(document.checked)}
                disabled={!canManageCommunity || !document.filename}
                onChange={(event) => {
                  const result = onUpdateCommunityDocument(goal.id, document.id, { checked: event.target.checked });
                  setCommunityError(result?.error || "");
                }}
              />
            </label>
          ))}
          {!communityVerified && (
            <p className="verification-lock" role="status">Pending Verification · Disbursements are locked until all three document filenames are checked.</p>
          )}
          {hasVerifiedDocuments && goal.community?.verificationStatus !== "Simulated Verified" && (
            canManageCommunity
              ? <button type="button" className="action-secondary" onClick={() => {
                const result = onVerifyCommunity(goal.id);
                setCommunityError(result?.error || "");
              }}>Mark Simulated Verified</button>
              : <p className="approval-wait">Admin-only control · a designated admin can update this demo status</p>
          )}
          {!canManageCommunity && <p className="approval-wait">Admin-only control · document metadata cannot be edited by this profile</p>}
        </section>
      )}
      <EvolvingPiggy goal={goal} reaction={reaction} celebrationKey={celebrationKey} />

      <section className="goal-recent">
        <div className="section-heading">
          <h3>Recent goal activity</h3>
          <button type="button" onClick={onOpenPassbook}>View passbook</button>
        </div>
        {goalTransactions.length ? goalTransactions.map((transaction) => (
          <TransactionRow key={transaction.id} transaction={transaction} goalName={goal.name} />
        )) : <p className="goal-empty">No contributions yet. Your first simulated coin starts the story.</p>}
      </section>

      {goal.type !== "Solo" && (
        <section className="member-breakdown">
          <h3>{goal.type} members</h3>
          {goal.members.map((member) => {
            const memberTotal = state.transactions
              .filter((item) => item.goalId === goal.id && item.type === "deposit" && item.user === member)
              .reduce((sum, item) => sum + item.amount, 0);
            return (
              <div className="member-progress" key={member}>
                <span>{member}</span>
                <strong>{currency(memberTotal)}</strong>
                {goal.type === "Community / Cause" && canManageCommunity &&
                  !goal.community?.admins?.includes(member) && (
                    <button type="button" className="invite-revoke" onClick={() => {
                      const memberRecord = goal.memberRecords?.find((record) => record.name === member);
                      const result = memberRecord
                        ? onRemoveCommunityMember(goal.id, memberRecord.id)
                        : { error: "Member metadata is missing." };
                      setCommunityError(result?.error || "");
                    }}>Remove member</button>
                  )}
                {goal.type === "Community / Cause" && !canManageCommunity &&
                  <small className="admin-only-note">Admin-only control</small>}
              </div>
            );
          })}
        </section>
      )}
      {role !== "Child" && ["Family", "Friends", "Community / Cause"].includes(goal.type) && (
        <section className="goal-invite-panel">
          <h3>Goal Invite Codes · Simulated Demo</h3>
          <p>Codes are scoped to this goal, expire in 24 hours, burn after one use, and are stored locally in this browser.</p>
          {goal.type === "Community / Cause" && !canManageCommunity
            ? <p className="approval-wait">Admin-only control · only a designated admin can issue or revoke codes</p>
            : (
              <div className="invite-generate-row">
                {goal.type === "Family" && (
                  <Field label="Child name" value={inviteName} onChange={(event) => setInviteName(event.target.value)} />
                )}
                {goal.type === "Community / Cause" && (
                  <Field label="Invite role · Simulated Demo">
                    <select value={communityInviteRole} onChange={(event) => setCommunityInviteRole(event.target.value)}>
                      <option value="member">Member</option>
                      <option value="trustee">Co-admin / Trustee</option>
                    </select>
                  </Field>
                )}
                <button type="button" className="action-secondary" onClick={() => {
                  const roleToInvite = goal.type === "Family" ? "child" : goal.type === "Community / Cause" ? communityInviteRole : "member";
                  const invite = onGenerateInvite(goal.id, roleToInvite, inviteName);
                  if (invite?.error) setRequestError(invite.error);
                  else {
                    setGeneratedInvite(invite.code);
                    setInviteName("");
                    setRequestError("");
                  }
                }}>
                  {goal.type === "Family" ? "Add Child (Generate Demo Code)" : "Generate Goal Invite Code"}
                </button>
              </div>
            )}
          {generatedInvite && <p className="generated-invite-code">New Goal Invite Code: <strong>{generatedInvite}</strong> · Simulated Demo</p>}
          {requestError && <p className="dashboard-error" role="alert">{requestError}</p>}
          {(state.inviteCodes || []).filter((invite) => invite.goalId === goal.id).map((invite) => (
            <div className="invite-code-row" key={invite.id}>
              <div><strong>{invite.code}</strong><span>{invite.role} · {invite.status} · expires {new Date(invite.expiresAt).toLocaleString("en-IN")}</span></div>
              {invite.status === "active" && (goal.type !== "Community / Cause" || canManageCommunity) && (
                <button type="button" className="invite-revoke" onClick={() => {
                  const result = onRevokeInvite(invite.id);
                  if (result?.error) setRequestError(result.error);
                }}>Revoke</button>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export default Dashboard;
