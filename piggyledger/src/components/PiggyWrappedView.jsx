import { useEffect, useRef, useState } from "react";
import {
  currency,
  getAchievements,
  getMonthSummary,
  getWrappedActivityBuckets,
  getWrappedInsights,
  goalProgress,
  monthKey,
} from "../finance";
import { PageHeader, EmptyState } from "./Common";
import "./PiggyWrappedView.css";

const monthOptions = (monthsBack = 12) => {
  const options = [];
  const date = new Date();
  date.setDate(1);
  for (let index = 0; index < monthsBack; index += 1) {
    const current = new Date(date);
    options.push({
      value: monthKey(current),
      label: current.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    });
    date.setMonth(date.getMonth() - 1);
  }
  return options;
};

function playFanfare() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return () => {};
  let context;
  try {
    context = new AudioContextClass();
    const start = context.currentTime;
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = start + index * 0.22;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(index === 2 ? 0.16 : 0.1, at + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.48);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.5);
    });
  } catch {
    if (context) context.close().catch(() => {});
    return () => {};
  }
  const timeout = window.setTimeout(() => context.close().catch(() => {}), 1200);
  return () => {
    window.clearTimeout(timeout);
    if (context.state !== "closed") context.close().catch(() => {});
  };
}

function getYearOptions(transactions) {
  const years = new Set([String(new Date().getFullYear())]);
  transactions.forEach((transaction) => {
    if (transaction.timestamp) years.add(transaction.timestamp.slice(0, 4));
  });
  return [...years].sort((first, second) => Number(second) - Number(first));
}

function PiggyWrappedView({ state, soundEnabled, onMarkWrappedSeen }) {
  const [mode, setMode] = useState("month");
  const [month, setMonth] = useState(monthKey(new Date()));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [slide, setSlide] = useState(0);
  const [replayKey, setReplayKey] = useState(null);
  const summaryRef = useRef(null);
  const period = mode === "month" ? month : year;
  const wrappedKey = `${mode}:${period}`;
  const seenWrappedKeys = state.seenWrappedKeys || [];
  const showIntro = replayKey === wrappedKey || !seenWrappedKeys.includes(wrappedKey);
  const label = mode === "month"
    ? monthOptions().find((option) => option.value === month)?.label || month
    : year;
  const insights = getWrappedInsights(state, mode, period);
  const activity = getWrappedActivityBuckets(state.transactions, mode, period);
  const activityMax = Math.max(1, ...activity.values);
  const summary = mode === "month"
    ? getMonthSummary(state.transactions, month)
    : (() => {
      const filtered = state.transactions.filter((transaction) => transaction.timestamp?.slice(0, 4) === year);
      const deposits = filtered.filter((transaction) => transaction.type === "deposit");
      const withdrawals = filtered.filter((transaction) => transaction.type === "withdraw");
      const busiestIndex = activity.values.indexOf(Math.max(...activity.values));
      return {
        deposits: deposits.reduce((sum, item) => sum + Number(item.amount || 0), 0),
        depositCount: deposits.length,
        withdrawals: withdrawals.reduce((sum, item) => sum + Number(item.amount || 0), 0),
        net: insights.totalSaved,
        biggestDeposit: deposits.reduce((largest, item) => Math.max(largest, Number(item.amount || 0)), 0),
        busiestWeek: activity.values.some((value) => value > 0) ? activity.labels[busiestIndex] : null,
        previousMonthDeposits: 0,
      };
    })();
  const activeMilestones = getAchievements(state).filter((item) => item.unlocked);
  const completedGoals = state.goals.filter((goal) => Number(goal.goal) > 0 && goalProgress(goal) >= 100).length;
  const leadingGoal = state.goals.slice().sort((first, second) => goalProgress(second) - goalProgress(first))[0];

  useEffect(() => {
    if (!showIntro || !soundEnabled) return undefined;
    return playFanfare();
  }, [showIntro, soundEnabled, wrappedKey]);

  const dismissIntro = () => {
    setReplayKey(null);
    if (!seenWrappedKeys.includes(wrappedKey)) onMarkWrappedSeen(wrappedKey);
  };

  const slides = [
    {
      eyebrow: label,
      title: "Your saving story",
      copy: insights.hasActivity
        ? "Here is what happened in this simulated period."
        : "No transaction activity was recorded for this period.",
      accent: "🐷",
    },
    {
      eyebrow: "Money moved",
      title: currency(summary.deposits),
      copy: `${summary.depositCount} deposits produced a net of ${currency(summary.net)}. Withdrawals: ${currency(summary.withdrawals)}.`,
      accent: "＋",
    },
    {
      eyebrow: "Your strongest moments",
      title: summary.busiestWeek || "No busiest period",
      copy: summary.biggestDeposit > 0
        ? `The biggest deposit was ${currency(summary.biggestDeposit)}.`
        : "No deposit was recorded, so there is no biggest contribution.",
      accent: "★",
    },
    {
      eyebrow: "Goals & milestones",
      title: `${completedGoals} ${completedGoals === 1 ? "goal" : "goals"} completed`,
      copy: leadingGoal
        ? `${leadingGoal.name} is ${Math.round(goalProgress(leadingGoal))}% complete. ${activeMilestones.length} achievements are unlocked from your current demo state.`
        : "There are no goals to report yet.",
      accent: `${Math.round(state.goals.length ? state.goals.reduce((sum, goal) => sum + goalProgress(goal), 0) / state.goals.length : 0)}%`,
    },
    {
      eyebrow: "Piggy Wrapped",
      title: insights.mostContributedGoal?.name || "Your next goal",
      copy: insights.hasActivity
        ? `${currency(insights.totalSaved)} net activity this ${mode === "month" ? "month" : "year"}. Money Buddy: ${insights.moneyBuddy?.name || "No shared contributor recorded"}.`
        : "Start a simulation in this demo to give your next recap a story.",
      accent: "P",
    },
  ];

  const downloadCard = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 675;
    const context = canvas.getContext("2d");
    if (!context) return;

    context.fillStyle = "#f7eee6";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#29252a";
    context.font = "700 34px sans-serif";
    context.fillText("PiggyLedger · Simulated Demo", 70, 82);
    context.fillStyle = "#ff8fa3";
    context.fillRect(70, 112, 1060, 8);

    context.fillStyle = "#29252a";
    context.font = "800 72px sans-serif";
    context.fillText(label, 70, 210);
    context.font = "700 54px sans-serif";
    context.fillText(`Deposits ${currency(summary.deposits)}`, 70, 305);
    context.fillText(`Net savings ${currency(summary.net)}`, 70, 370);
    context.font = "600 34px sans-serif";
    context.fillStyle = "#625960";
    context.fillText(`Most contributed goal: ${insights.mostContributedGoal?.name || "None recorded"}`, 70, 448);
    context.fillText(`Money Buddy: ${insights.moneyBuddy?.name || "None recorded"}`, 70, 495);
    context.fillText(`${completedGoals} goal(s) completed · ${activeMilestones.length} achievements unlocked`, 70, 542);

    context.fillStyle = "#29252a";
    context.font = "800 92px sans-serif";
    context.textAlign = "right";
    context.fillText("P", 1060, 620);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `piggyledger-wrapped-${mode}-${period}.png`;
      anchor.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  };

  return (
    <div className="demo-view">
      <PageHeader
        eyebrow="Piggy Wrapped · Simulated Demo"
        title={`Your savings ${mode === "month" ? "month" : "year"}`}
        description="Every recap, co-contributor, and activity bar is derived only from saved demo transactions."
        action={
          <div className="wrapped-toolbar">
            <div className="wrapped-period-tabs" role="tablist" aria-label="Wrapped period">
              <button type="button" role="tab" aria-selected={mode === "month"} onClick={() => { setMode("month"); setSlide(0); }}>Monthly</button>
              <button type="button" role="tab" aria-selected={mode === "year"} onClick={() => { setMode("year"); setSlide(0); }}>Yearly</button>
            </div>
            {mode === "month" ? (
              <label className="wrapped-month">
                <span>Month</span>
                <select value={month} onChange={(event) => { setMonth(event.target.value); setSlide(0); }}>
                  {monthOptions().map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            ) : (
              <label className="wrapped-month">
                <span>Year</span>
                <select value={year} onChange={(event) => { setYear(event.target.value); setSlide(0); }}>
                  {getYearOptions(state.transactions).map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            )}
          </div>
        }
      />

      {insights.hasActivity ? (
        <>
          <section className="wrapped-activity-card" aria-label={`${mode === "month" ? "Weekly" : "Monthly"} transaction activity`}>
            <div className="wrapped-activity-heading">
              <h2>{mode === "month" ? "Weekly activity" : "Monthly activity"}</h2>
              <span>Deposits + withdrawals · Simulated Demo</span>
            </div>
            <div className={`wrapped-bars wrapped-bars-${mode}`}>
              {activity.values.map((value, index) => (
                <div className="wrapped-bar-column" key={activity.labels[index]}>
                  <div className="wrapped-bar-track">
                    <span style={{ height: `${value ? Math.max(5, (value / activityMax) * 100) : 0}%` }} title={currency(value)} />
                  </div>
                  <small>{activity.labels[index]}</small>
                  <strong>{currency(value)}</strong>
                </div>
              ))}
            </div>
          </section>
          <section className="wrapped-deck" ref={summaryRef} aria-label="Piggy Wrapped slides">
            <article className="wrapped-card" key={`${wrappedKey}-${slide}`}>
              <span className="wrapped-accent" aria-hidden="true">{slides[slide].accent}</span>
              <p>{slides[slide].eyebrow}</p>
              <h2>{slides[slide].title}</h2>
              <span className="wrapped-copy">{slides[slide].copy}</span>
              <small>{slide + 1} / {slides.length}</small>
            </article>
          </section>
          <div className="wrapped-controls">
            <button type="button" className="wrapped-arrow" onClick={() => setSlide((current) => Math.max(0, current - 1))} disabled={slide === 0} aria-label="Previous recap slide">←</button>
            <div className="wrapped-dots" aria-label="Recap slide selection">
              {slides.map((item, index) => (
                <button type="button" key={item.eyebrow} className={index === slide ? "active" : ""} onClick={() => setSlide(index)} aria-label={`Go to slide ${index + 1}`} aria-current={index === slide ? "true" : undefined} />
              ))}
            </div>
            <button type="button" className="wrapped-arrow" onClick={() => setSlide((current) => Math.min(slides.length - 1, current + 1))} disabled={slide === slides.length - 1} aria-label="Next recap slide">→</button>
          </div>
          <div className="wrapped-download-row">
            <div>
              <strong>Simulated Demo summary</strong>
              <span>Download a 1200 × 675 PNG recap card.</span>
            </div>
            <div className="wrapped-actions">
              <button type="button" className="demo-secondary" onClick={() => setReplayKey(wrappedKey)}>Replay Intro</button>
              <button type="button" className="demo-primary" onClick={downloadCard}>Download Summary Card</button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState
          title={`No ${mode === "month" ? "transactions this month" : "transactions this year"}`}
          icon="📅"
          action={<button type="button" className="demo-secondary" onClick={() => setReplayKey(wrappedKey)}>Replay Intro</button>}
        >
          This recap is intentionally empty. No historical deposits or withdrawals have been invented.
        </EmptyState>
      )}

      {showIntro && (
        <div className="wrapped-intro" role="dialog" aria-modal="true" aria-labelledby="wrapped-intro-title">
          <div className="wrapped-intro-card">
            <div className="wrapped-intro-pig" aria-hidden="true">🐷</div>
            <p className="wrapped-intro-kicker">Piggy has a little recap</p>
            <h2 id="wrapped-intro-title">Tan-ta-dan! <span>· Simulated Demo</span></h2>
            <p className="wrapped-intro-period">{label}</p>
            <div className="wrapped-intro-stats">
              <article><span>Most Contributed Goal</span><strong>{insights.mostContributedGoal?.name || "None recorded"}</strong></article>
              <article><span>Goals Completed</span><strong>{insights.goalsCompleted}</strong></article>
              <article><span>Total Saved · period net</span><strong>{currency(insights.totalSaved)}</strong></article>
              <article><span>Money Buddy</span><strong>{insights.moneyBuddy?.name || "No shared contributor yet"}</strong></article>
            </div>
            <p className="wrapped-intro-note">The fanfare follows the app Sound toggle and may be muted by browser autoplay settings.</p>
            <button type="button" className="demo-primary" onClick={dismissIntro}>See my Wrapped</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default PiggyWrappedView;
