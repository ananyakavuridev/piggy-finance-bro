import { useMemo, useState } from "react";
import {
  currency,
  DEMO_TRANSACTION_CAP,
  getGoalStatus,
  getHomeUrgencyNudges,
  getMonthSummary,
  goalProgress,
  isValidGoalDate,
  shortDate,
  todayISO,
} from "../finance";
import { validateDemoTransaction } from "../demoStore";
import { Field, PageHeader, ProgressBar, StatCard, EmptyState, TransactionRow, Modal } from "./Common";
import EvolvingPiggy from "./EvolvingPiggy";
import GoalDeadlineActions from "./GoalDeadlineActions";
import "./DemoViews.css";

export function HomeView({
  state,
  role,
  activeGoal,
  celebrationKey,
  onOpenGoals,
  onOpenGoal,
  onOpenLetter,
  onDeposit,
  onExtendDeadline,
  canManageGoal,
}) {
  const [extendGoalId, setExtendGoalId] = useState(null);
  const [extendDate, setExtendDate] = useState("");
  const [quickDepositGoalId, setQuickDepositGoalId] = useState(null);
  const [quickDepositAmount, setQuickDepositAmount] = useState("");
  const [quickDepositReason, setQuickDepositReason] = useState("");
  const [quickError, setQuickError] = useState("");
  const [quickProcessing, setQuickProcessing] = useState(false);
  const totalSaved = state.goals.reduce((sum, goal) => sum + Number(goal.savedAmount || 0), 0);
  const activeGoals = state.goals.filter((goal) => !goal.closed).length;
  const latest = state.transactions.slice().reverse().filter((item) => item.type === "deposit").slice(0, 3);
  const nudges = getHomeUrgencyNudges(state.goals);
  const extendGoal = state.goals.find((goal) => goal.id === extendGoalId);
  const quickDepositGoal = state.goals.find((goal) => goal.id === quickDepositGoalId);

  const extend = (event) => {
    event.preventDefault();
    if (!isValidGoalDate(extendDate)) {
      setQuickError("Choose today or a future date for this simulated goal.");
      return;
    }
    const result = onExtendDeadline(extendGoalId, extendDate);
    if (result?.error) {
      setQuickError(result.error);
      return;
    }
    setExtendGoalId(null);
    setExtendDate("");
    setQuickError("");
  };

  const contribute = (event) => {
    event.preventDefault();
    const amount = Number(quickDepositAmount);
    const validation = validateDemoTransaction(state, {
      type: "deposit",
      amount,
      goalId: quickDepositGoalId,
      reason: quickDepositReason,
    });
    if (!validation.valid) {
      setQuickError(validation.error);
      return;
    }
    setQuickProcessing(true);
    const result = onDeposit(quickDepositGoalId, amount, quickDepositReason);
    setQuickProcessing(false);
    if (result?.error) {
      setQuickError(result.error);
      return;
    }
    setQuickDepositGoalId(null);
    setQuickDepositAmount("");
    setQuickDepositReason("");
    setQuickError("");
  };

  return (
    <div className="demo-view">
      <PageHeader
        eyebrow="Good to see you"
        title={`Hello, ${state.profile.name}.`}
        description="A calm look at what your simulated savings are doing."
        action={<span className="home-demo-label">Simulated Demo</span>}
      />
      {state.goals.length > 0 && (
        <section className={`home-urgency-strip ${nudges.length ? "has-urgency" : "is-calm"}`} aria-label="Savings goal attention">
          <div className="urgency-strip-heading">
            <strong>{nudges.length ? "Needs Attention" : "All goals are on track"}</strong>
            <span>Simulated Demo · based on your saved goal dates and progress</span>
          </div>
          {nudges.length ? (
            <div className="urgency-items">
              {nudges.slice(0, 3).map((nudge) => (
                <article className={`urgency-item urgency-${nudge.type}`} key={`${nudge.type}-${nudge.goal.id}`}>
                  <div className="urgency-copy">
                    <span>{nudge.type === "overdue" ? "Deadline passed" : nudge.type === "deadline-near" ? "Deadline near" : "Almost there"}</span>
                    <strong>{nudge.goal.name}</strong>
                    <p>
                      {nudge.type === "overdue"
                        ? "This goal needs a new plan."
                        : nudge.type === "deadline-near"
                          ? nudge.daysRemaining === 0 ? "Deadline is today." : `Deadline in ${nudge.daysRemaining} days.`
                          : `Just ${currency(nudge.remaining)} left to finish!`}
                    </p>
                  </div>
                  <div className="urgency-actions">
                    {nudge.type === "overdue" ? (
                      canManageGoal(nudge.goal)
                        ? <button type="button" onClick={() => {
                          setExtendGoalId(nudge.goal.id);
                          setExtendDate("");
                          setQuickError("");
                        }}>Extend Deadline</button>
                        : <span className="admin-only-note">Admin-only control</span>
                    ) : (
                      <button type="button" onClick={() => {
                        setQuickDepositGoalId(nudge.goal.id);
                        setQuickDepositAmount("");
                        setQuickDepositReason("");
                        setQuickError("");
                      }}>Contribute Now</button>
                    )}
                    <button type="button" className="urgency-view" onClick={() => onOpenGoal(nudge.goal.id)}>View Goal</button>
                  </div>
                </article>
              ))}
              {nudges.length > 3 && <p className="urgency-more">+{nudges.length - 3} more goals need attention</p>}
            </div>
          ) : <p className="urgency-calm-copy">No overdue, near-deadline, or almost-complete goals right now.</p>}
        </section>
      )}
      <section className="home-stats">
        {role !== "Child" && <StatCard icon="◎" label="Simulated wallet" value={currency(state.walletBalance)} note="Demo balance only" />}
        <StatCard icon="◉" label="Saved across goals" value={currency(totalSaved)} note={`${activeGoals} active ${activeGoals === 1 ? "goal" : "goals"}`} />
        <StatCard icon="✦" label="Recent progress" value={latest.length ? currency(latest.reduce((sum, item) => sum + item.amount, 0)) : currency(0)} note="Recent contributions" />
      </section>
      {activeGoal && <EvolvingPiggy goal={activeGoal} reaction="Every simulated wallet top-up gives Piggy a little sparkle." celebrationKey={celebrationKey} />}

      <section className="home-goals">
        <div className="section-heading">
          <h2>Your goals</h2>
          <button type="button" onClick={onOpenGoals}>View all</button>
        </div>
        {state.goals.length ? (
          <div className="home-goal-grid">
            {state.goals.slice(0, 4).map((goal) => (
              <button type="button" className={`home-goal-card home-goal-status-${getGoalStatus(goal).id}`} key={goal.id} onClick={() => onOpenGoal(goal.id)}>
                  <div>
                    <span>{goal.type}</span>
                    <strong>{goal.name}</strong>
                    <span className={`goal-status-badge goal-status-${getGoalStatus(goal).id}`}>
                      {getGoalStatus(goal).id === "overdue" && <i aria-hidden="true" />}
                      {getGoalStatus(goal).label}
                    </span>
                  </div>
                <b>{currency(goal.savedAmount)} <small>of {currency(goal.goal)}</small></b>
                <ProgressBar value={goalProgress(goal)} label={`${goal.name} progress`} />
              </button>
            ))}
          </div>
        ) : (
          <EmptyState title="No goals yet" icon="🐷" action={<button type="button" className="demo-primary" onClick={onOpenGoals}>Create a goal</button>}>
            Start with a solo, family, friends, or community cause goal.
          </EmptyState>
        )}
      </section>

      <section className="home-letter-card">
        <div><span>✦ Piggy Letter</span><h2>A useful note, when AI is connected.</h2></div>
        <button type="button" onClick={onOpenLetter}>Open mailbox</button>
      </section>
      {extendGoal && (
        <Modal title={`Extend ${extendGoal.name}`} onClose={() => { setExtendGoalId(null); setQuickError(""); }}>
          <form onSubmit={extend} className="deadline-form">
            <p>Choose a new target date. This only updates the simulated goal plan.</p>
            <Field label="New target date · Simulated Demo" type="date" min={todayISO()} value={extendDate} onChange={(event) => setExtendDate(event.target.value)} />
            {quickError && <p className="dashboard-error" role="alert">{quickError}</p>}
            <div className="modal-actions">
              <button type="button" className="demo-secondary" onClick={() => setExtendGoalId(null)}>Cancel</button>
              <button type="submit" className="demo-primary">Save new deadline</button>
            </div>
          </form>
        </Modal>
      )}
      {quickDepositGoal && (
        <Modal title={`Contribute to ${quickDepositGoal.name}`} onClose={() => { setQuickDepositGoalId(null); setQuickError(""); }}>
          <form onSubmit={contribute} className="deadline-form">
            <Field label="Simulated contribution (₹)" type="number" min="1" step="1" value={quickDepositAmount} onChange={(event) => setQuickDepositAmount(event.target.value)} />
            {Number(quickDepositAmount) > DEMO_TRANSACTION_CAP && (
              <Field label="Required reason for high-value contribution" value={quickDepositReason} onChange={(event) => setQuickDepositReason(event.target.value)} />
            )}
            {quickError && <p className="dashboard-error" role="alert">{quickError}</p>}
            <div className="modal-actions">
              <button type="button" className="demo-secondary" onClick={() => setQuickDepositGoalId(null)}>Cancel</button>
              <button type="submit" className="demo-primary" disabled={quickProcessing}>{quickProcessing ? "Processing…" : "Add simulated contribution"}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function GoalsView({ state, role, onCreate, onOpenGoal, onExtendDeadline, onCloseGoal, onRedeemInvite, canManageGoal }) {
  const [inviteCode, setInviteCode] = useState("");
  const [memberName, setMemberName] = useState(state.profile.name);
  const [inviteError, setInviteError] = useState("");
  return (
    <div className="demo-view">
      <PageHeader eyebrow="Savings map" title="Your goals" description={role === "Child" ? "Family goals you can participate in." : "Personal targets, shared adventures, and causes."} action={role !== "Child" && <button type="button" className="demo-primary" onClick={onCreate}>＋ New goal</button>} />
      <section className="redeem-invite-panel">
        <form onSubmit={(event) => {
          event.preventDefault();
          const result = onRedeemInvite(inviteCode, memberName);
          if (result?.error) setInviteError(result.error);
          else {
            setInviteCode("");
            setInviteError("");
          }
        }}>
          <Field
            label={role === "Child" ? "Joining as" : "Demo member name"}
            value={role === "Child" ? state.profile.name : memberName}
            disabled={role === "Child"}
            onChange={(event) => setMemberName(event.target.value)}
          />
          <Field label="Redeem a Goal Invite Code">
            <input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} placeholder="PIG-FAM-8X4K-92M" />
          </Field>
          <button type="submit" className="demo-secondary">Redeem code</button>
        </form>
        <p>Goal-scoped, one-use codes expire after 24 hours and are stored locally · Simulated Demo.</p>
        {inviteError && <p className="demo-error" role="alert">{inviteError}</p>}
      </section>
      {state.goals.length ? (
        <div className="goals-grid">
          {state.goals.map((goal) => (
            <article className={`goal-card goal-card-${getGoalStatus(goal).id}`} key={goal.id}>
              <button type="button" className="goal-card-link" onClick={() => onOpenGoal(goal.id)}>
                <div className="goal-card-top">
                  <span>{goal.type} · Simulated Demo</span>
                  <span className={`goal-status-badge goal-status-${getGoalStatus(goal).id}`}>
                    {getGoalStatus(goal).id === "overdue" && <i aria-hidden="true" />}
                    {getGoalStatus(goal).label}
                  </span>
                  {goal.date && <small>Due {shortDate(goal.date)}</small>}
                </div>
                <h2>{goal.name}</h2>
                <strong>{currency(goal.savedAmount)} <small>/ {currency(goal.goal)}</small></strong>
                <ProgressBar value={goalProgress(goal)} label={`${goal.name} progress`} />
                {goal.members?.length > 1 && <p>{goal.members.length} simulated members</p>}
                {goal.community?.verificationStatus && <span className="simulated-verification">{goal.community.verificationStatus} · Simulated Demo</span>}
              </button>
              <GoalDeadlineActions
                goal={goal}
                onExtend={onExtendDeadline}
                onCloseGoal={onCloseGoal}
                disabled={goal.closed}
                canManage={canManageGoal(goal)}
              />
            </article>
          ))}
        </div>
      ) : <EmptyState title={role === "Child" ? "No Family goals yet" : "No savings goals"} icon="🐷" action={role !== "Child" && <button type="button" className="demo-primary" onClick={onCreate}>Create one</button>}>Your next goal will appear here.</EmptyState>}
    </div>
  );
}

export function WalletView({ state, onUpdateWallet }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const recent = state.transactions.slice().reverse().filter((item) => item.type === "fund").slice(0, 5);

  const addFunds = (event) => {
    event.preventDefault();
    const numeric = Number(amount);
    const validation = validateDemoTransaction(state, { type: "fund", amount: numeric, reason });
    if (!validation.valid) {
      setError(validation.error);
      return;
    }
    setProcessing(true);
    const result = onUpdateWallet(numeric, reason);
    window.setTimeout(() => setProcessing(false), 350);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setAmount("");
    setReason("");
    setError("");
  };

  return (
    <div className="demo-view">
      <PageHeader eyebrow="Simulated money" title="Wallet" description="Every balance here is demo-only and stays on this device." />
      <section className="wallet-layout">
        <article className="wallet-balance-card">
          <span>Simulated Demo balance</span>
          <strong>{currency(state.walletBalance)}</strong>
          <p>No bank account is connected.</p>
        </article>
        <form className="wallet-add-form" onSubmit={addFunds}>
          <h2>Add demo funds</h2>
          <p className="transaction-actor">Active demo user: {state.profile.name} · Simulated Demo</p>
          <Field label="Amount (₹)" type="number" min="1" step="1" value={amount} onChange={(event) => setAmount(event.target.value)} />
          {Number(amount) > DEMO_TRANSACTION_CAP && (
            <Field label="Required reason for high-value top-up · Simulated Demo" value={reason} onChange={(event) => setReason(event.target.value)} />
          )}
          {error && <p className="demo-error" role="alert">{error}</p>}
          <button type="submit" className="demo-primary" disabled={processing}>{processing ? "Processing…" : "＋ Add to simulated wallet"}</button>
        </form>
      </section>
      <section className="wallet-history">
        <h2>Recent wallet activity</h2>
        {recent.length ? recent.map((item) => <TransactionRow key={item.id} transaction={item} />) : <p>No wallet activity yet.</p>}
      </section>
    </div>
  );
}

export function PassbookView({ state, onOpenWallet }) {
  const [filter, setFilter] = useState("all");
  const [goalFilter, setGoalFilter] = useState("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => state.transactions.slice().reverse().filter((transaction) => {
    if (filter !== "all" && transaction.type !== filter) return false;
    if (goalFilter !== "all" && transaction.goalId !== goalFilter) return false;
    const goalName = state.goals.find((goal) => goal.id === transaction.goalId)?.name || "";
    const haystack = `${transaction.description} ${transaction.user} ${goalName}`.toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  }), [state, filter, goalFilter, search]);

  return (
    <div className="demo-view">
      <PageHeader eyebrow="Simulated Demo" title="Passbook" description="A readable history of wallet and goal activity." action={onOpenWallet && <button type="button" className="demo-secondary" onClick={onOpenWallet}>Open wallet</button>} />
      <div className="passbook-controls">
        <label>Type
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">All activity</option>
            <option value="fund">Wallet funds</option>
            <option value="deposit">Deposits</option>
            <option value="withdraw">Withdrawals</option>
          </select>
        </label>
        <label>Goal
          <select value={goalFilter} onChange={(event) => setGoalFilter(event.target.value)}>
            <option value="all">All goals</option>
            {state.goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}
          </select>
        </label>
        <label>Search
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Member or description" />
        </label>
      </div>
      <section className="passbook-list">
        {filtered.length ? filtered.map((transaction) => (
          <TransactionRow
            key={transaction.id}
            transaction={transaction}
            goalName={state.goals.find((goal) => goal.id === transaction.goalId)?.name}
          />
        )) : <EmptyState title="No matching activity" icon="▤">Try another filter or search.</EmptyState>}
      </section>
    </div>
  );
}

export function WrappedView({ state }) {
  const month = new Date().toISOString().slice(0, 7);
  const summary = getMonthSummary(state.transactions, month);
  return (
    <div className="demo-view">
      <PageHeader eyebrow="Piggy Wrapped" title="Your savings month" description="A recap built only from transactions already in this demo." />
      {summary.depositCount === 0 && summary.withdrawals === 0 ? (
        <EmptyState title="This month is still quiet" icon="📅">No deposits or withdrawals are recorded for this month yet.</EmptyState>
      ) : (
        <div className="wrapped-grid">
          <StatCard icon="＋" label="Deposits" value={currency(summary.deposits)} note={`${summary.depositCount} deposits`} />
          <StatCard icon="↗" label="Withdrawals" value={currency(summary.withdrawals)} note="Simulated Demo" />
          <StatCard icon="≈" label="Net savings" value={currency(summary.net)} note={`Previous month: ${currency(summary.previousMonthDeposits)} deposits`} />
          <StatCard icon="🏆" label="Biggest deposit" value={currency(summary.biggestDeposit)} note={summary.busiestWeek || "No active week"} />
        </div>
      )}
    </div>
  );
}

export function LetterView() {
  return (
    <div className="demo-view">
      <PageHeader eyebrow="Mailbox" title="Piggy Letter" description="AI generation is pending in the dedicated AI step." />
      <EmptyState title="Mailbag is waiting" icon="✉" action={<span className="pending-label">Not generated · no fictional summary</span>}>
        Real goal and transaction data will be used in a later phase. No letter is being invented here.
      </EmptyState>
    </div>
  );
}

export function ChatView() {
  return (
    <div className="demo-view">
      <PageHeader eyebrow="Ask Piggy" title="Piggy Chat" description="The conversation engine is waiting for the dedicated AI repair step." />
      <EmptyState title="Piggy is not connected yet" icon="🐷" action={<span className="pending-label">No demo response is fabricated</span>}>
        The app will use your current goal and transaction data only after the AI configuration is restored.
      </EmptyState>
    </div>
  );
}

export function SettingsView({ state, onNameChange, onSoundToggle, onReset }) {
  const [name, setName] = useState(state.profile.name);
  return (
    <div className="demo-view">
      <PageHeader eyebrow="Preferences" title="Settings" description="Manage the demo profile and local experience." />
      <section className="settings-layout">
        <form className="settings-card" onSubmit={(event) => { event.preventDefault(); onNameChange(name.trim() || "Alex"); }}>
          <h2>Demo profile</h2>
          <Field label="Name" value={name} onChange={(event) => setName(event.target.value)} />
          <button type="submit" className="demo-primary">Save name</button>
        </form>
        <article className="settings-card">
          <h2>Sound</h2>
          <p>Small click effects are muted by default.</p>
          <button type="button" className="demo-secondary" onClick={onSoundToggle}>{state.profile.soundEnabled ? "Mute sound" : "Enable sound"}</button>
        </article>
        <article className="settings-card settings-danger">
          <h2>Reset demo</h2>
          <p>This restores the sample goal, wallet, activity, letters, and chat.</p>
          <button type="button" className="danger-button" onClick={onReset}>Reset Demo Data</button>
        </article>
        <article className="settings-card">
          <h2>About this demo</h2>
          <p>Wallet balances and transactions are simulated. No real money, bank, login, or production database is used.</p>
        </article>
      </section>
    </div>
  );
}
