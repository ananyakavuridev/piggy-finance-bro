import { useCallback, useEffect, useMemo, useState } from "react";
import {
  currency,
  getAchievements,
  getMonthSummary,
  getWrappedActivityBuckets,
  getWrappedInsights,
  getYearSummary,
  goalProgress,
  monthKey,
} from "../finance";
import { playWrappedSound } from "../utils/wrappedAudio";
import { EmptyState, PageHeader } from "./Common";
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
  const [storySlide, setStorySlide] = useState(0);
  const [replayKey, setReplayKey] = useState(null);
  const [suspenseRevealed, setSuspenseRevealed] = useState(false);
  const [countedSaved, setCountedSaved] = useState(0);
  const period = mode === "month" ? month : year;
  const wrappedKey = period;
  const seenWrappedKeys = useMemo(() => state.seenWrappedKeys || [], [state.seenWrappedKeys]);
  const insights = getWrappedInsights(state, mode, period);
  const activity = getWrappedActivityBuckets(state.transactions, mode, period);
  const activityMax = Math.max(1, ...activity.values);
  const summary = mode === "month"
    ? getMonthSummary(state.transactions, month)
    : getYearSummary(state.transactions, year);
  const label = mode === "month"
    ? monthOptions().find((option) => option.value === month)?.label || month
    : year;
  const storyOpen = replayKey === wrappedKey ||
    (!seenWrappedKeys.includes(wrappedKey) && insights.hasActivity);
  const topGoal = state.goals.find((goal) => goal.id === insights.mostContributedGoal?.goalId);
  const unlockedAchievements = getAchievements(state).filter((achievement) => achievement.unlocked);
  const completedGoals = state.goals.filter((goal) => Number(goal.goal) > 0 && goalProgress(goal) >= 100);
  const nextGoal = state.goals
    .filter((goal) => Number(goal.goal) > 0 && goalProgress(goal) < 100)
    .sort((first, second) => goalProgress(second) - goalProgress(first))[0];
  const nextGoalProgress = nextGoal ? Math.round(goalProgress(nextGoal)) : null;
  const moneyBuddyName = insights.moneyBuddy?.name ||
    (insights.hasGroupActivity ? "No buddy recorded yet" : "Solo Legend — You!");
  const totalSaved = Math.max(0, summary.deposits);

  useEffect(() => {
    if (!storyOpen || ![1, 4].includes(storySlide)) return undefined;
    if (storySlide === 4) playWrappedSound("drumroll", soundEnabled);
    const timer = window.setTimeout(() => {
      setSuspenseRevealed(true);
      if (storySlide === 1) playWrappedSound("celebration", soundEnabled);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [soundEnabled, storyOpen, storySlide, wrappedKey]);

  useEffect(() => {
    if (!storyOpen || storySlide !== 2) return undefined;
    const target = Math.round(totalSaved);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = window.requestAnimationFrame(() => setCountedSaved(target));
      return () => window.cancelAnimationFrame(frame);
    }

    let frame;
    let startTime;
    const tick = (time) => {
      if (startTime === undefined) startTime = time;
      const progress = Math.min(1, (time - startTime) / 900);
      const eased = 1 - ((1 - progress) ** 3);
      setCountedSaved(Math.round(target * eased));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [storyOpen, storySlide, totalSaved]);

  const finishStory = useCallback(() => {
    setReplayKey(null);
    if (!seenWrappedKeys.includes(wrappedKey)) onMarkWrappedSeen(wrappedKey);
  }, [onMarkWrappedSeen, seenWrappedKeys, wrappedKey]);

  const advanceStory = useCallback((direction = 1) => {
    playWrappedSound("whoosh", soundEnabled);
    const next = Math.min(5, Math.max(0, storySlide + direction));
    if (next === 1 || next === 4) setSuspenseRevealed(false);
    if (next === 2) setCountedSaved(0);
    setStorySlide(next);
  }, [soundEnabled, storySlide]);

  const replayStory = () => {
    setStorySlide(0);
    setSuspenseRevealed(false);
    setCountedSaved(0);
    setReplayKey(wrappedKey);
  };

  const changePeriod = (change) => {
    setStorySlide(0);
    setSlide(0);
    setSuspenseRevealed(false);
    setCountedSaved(0);
    change();
  };

  useEffect(() => {
    if (!storyOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        finishStory();
      } else if (event.key === "ArrowRight" || event.key === " " || event.code === "Space") {
        event.preventDefault();
        advanceStory();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        advanceStory(-1);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [advanceStory, finishStory, storyOpen]);

  const handleStageClick = (event) => {
    if (event.target.closest("button, a, input, select")) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const previousSide = event.clientX - bounds.left < bounds.width * 0.22;
    advanceStory(previousSide && storySlide > 0 ? -1 : 1);
  };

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
    context.fillText(`Total saved ${currency(totalSaved)}`, 70, 305);
    context.fillText(`Net ${currency(summary.net)}`, 70, 370);
    context.font = "600 34px sans-serif";
    context.fillStyle = "#625960";
    context.fillText(`Most contributed goal: ${insights.mostContributedGoal?.name || "None recorded"}`, 70, 448);
    context.fillText(`Money Buddy: ${moneyBuddyName}`, 70, 495);
    context.fillText(`${completedGoals.length} goal(s) complete · ${unlockedAchievements.length} milestones unlocked`, 70, 542);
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

  const normalSlides = [
    {
      eyebrow: label,
      title: "Your saving story",
      copy: "A recap from the transactions recorded for this simulated period.",
      accent: "🐷",
    },
    {
      eyebrow: "Total saved",
      title: currency(totalSaved),
      copy: `${summary.depositCount} deposits · net ${currency(summary.net)} after ${currency(summary.withdrawals)} in withdrawals.`,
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
      title: `${completedGoals.length} ${completedGoals.length === 1 ? "goal" : "goals"} complete now`,
      copy: nextGoal
        ? `${nextGoal.name} is ${nextGoalProgress}% complete. ${unlockedAchievements.length} milestones are unlocked in the current demo state.`
        : `${unlockedAchievements.length} milestones are unlocked in the current demo state.`,
      accent: "✦",
    },
    {
      eyebrow: "Piggy Wrapped",
      title: insights.mostContributedGoal?.name || "Your next goal",
      copy: `${currency(totalSaved)} saved this ${mode === "month" ? "month" : "year"}. Money Buddy: ${moneyBuddyName}.`,
      accent: "P",
    },
  ];

  const storySlides = [
    {
      className: "story-intro",
      content: (
        <>
          <div className="story-pig" aria-hidden="true">🐷</div>
          <p className="story-eyebrow">{label} · Simulated Demo</p>
          <h1 className="story-kinetic-title">Your Piggy<br />Wrapped is here.</h1>
          <p className="story-copy">A little story made only from what your demo ledger remembers.</p>
        </>
      ),
    },
    {
      className: "story-goal",
      content: suspenseRevealed ? (
        <div className="story-reveal-card" key={`goal-${wrappedKey}`}>
          <p className="story-eyebrow">Most contributed goal</p>
          <h1>{insights.mostContributedGoal?.name || "No goal contributions yet"}</h1>
          {insights.mostContributedGoal && (
            <>
              <strong className="story-reveal-amount">{currency(insights.mostContributedGoal.amount)}</strong>
              <span className="story-small-label">contributed in this period</span>
              <div className="story-goal-progress">
                <div
                  role="progressbar"
                  aria-label={`${topGoal?.name || "Top goal"} current progress`}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={Math.round(topGoal ? goalProgress(topGoal) : 0)}
                >
                  <span style={{ width: `${topGoal ? goalProgress(topGoal) : 0}%` }} />
                </div>
                <small>{topGoal ? `${Math.round(goalProgress(topGoal))}% complete now` : "Current progress unavailable"}</small>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="story-suspense">
          <span className="story-coin" aria-hidden="true">₹</span>
          <p className="story-eyebrow">A little suspense</p>
          <h1>The goal you loved the most...</h1>
        </div>
      ),
    },
    {
      className: "story-saved",
      content: (
        <>
          <p className="story-eyebrow">Coins made it count</p>
          <h1 className="story-count">{currency(countedSaved)}</h1>
          <h2>Total saved this {mode === "month" ? "month" : "year"}</h2>
          <p className="story-copy">Based on {summary.depositCount} recorded {summary.depositCount === 1 ? "deposit" : "deposits"} · Simulated Demo</p>
          <div className={`story-bars story-bars-${mode}`} aria-label={`${mode === "month" ? "Weekly" : "Monthly"} activity`}>
            {activity.values.map((value, index) => (
              <div className="story-bar-column" key={activity.labels[index]}>
                <div className="story-bar-track"><span style={{ height: `${value ? Math.max(6, (value / activityMax) * 100) : 0}%` }} /></div>
                <small>{activity.labels[index]}</small>
              </div>
            ))}
          </div>
        </>
      ),
    },
    {
      className: "story-milestones",
      content: (
        <>
          <p className="story-eyebrow">Goals & milestones</p>
          <h1>{completedGoals.length ? `${completedGoals.length} goal${completedGoals.length === 1 ? "" : "s"} complete` : "Every little step counts."}</h1>
          {(completedGoals.length || unlockedAchievements.length) > 0 && (
            <div className="story-badges">
              {completedGoals.map((goal) => <span className="story-badge" key={goal.id}>🏆 {goal.name}</span>)}
              {unlockedAchievements.map((achievement) => (
                <span className="story-badge" key={achievement.id}>{achievement.icon} {achievement.title}</span>
              ))}
            </div>
          )}
          {!completedGoals.length && nextGoal
            ? <p className="story-copy story-next-goal">Keep going — you’re {nextGoalProgress}% to your next goal: {nextGoal.name}.</p>
            : null}
          {!completedGoals.length && !nextGoal && !unlockedAchievements.length
            ? <p className="story-copy">Start a goal and your next milestone will have a real place in this story.</p>
            : null}
          <p className="story-data-note">Goal completion and milestone dates are not separately timestamped, so these badges reflect the current demo state.</p>
        </>
      ),
    },
    {
      className: "story-buddy",
      content: suspenseRevealed ? (
        <div className="story-buddy-reveal" key={`buddy-${wrappedKey}`}>
          <p className="story-eyebrow">Money Buddy · {label}</p>
          <h1>{moneyBuddyName}</h1>
          {insights.moneyBuddy
            ? <p className="story-copy">Your biggest co-contributor across goals you both touched, by recorded contribution amount.</p>
            : <p className="story-copy">No shared co-contributor was recorded for this persona in this period.</p>}
        </div>
      ) : (
        <div className="story-buddy-suspense">
          <div className="story-spotlight" aria-hidden="true" />
          <p className="story-eyebrow">One last reveal</p>
          <h1>And your Money Buddy this period is...</h1>
        </div>
      ),
    },
    {
      className: "story-final",
      content: (
        <div className="story-summary-card">
          <p className="story-eyebrow">Piggy Wrapped · {label}</p>
          <h1>Your saving story, in a nutshell.</h1>
          <div className="story-summary-stats">
            <article><span>Total saved</span><strong>{currency(totalSaved)}</strong></article>
            <article><span>Net after withdrawals</span><strong>{currency(summary.net)}</strong></article>
            <article><span>Most contributed goal</span><strong>{insights.mostContributedGoal?.name || "No goal contributions"}</strong></article>
            <article><span>Money Buddy</span><strong>{moneyBuddyName}</strong></article>
          </div>
          <span className="story-demo-stamp">Simulated Demo · No real money</span>
          <div className="story-final-actions">
            <button type="button" className="demo-secondary" onClick={downloadCard}>Download Summary Card (PNG)</button>
            <button type="button" className="demo-primary" onClick={finishStory}>View Full Breakdown</button>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="demo-view">
      <PageHeader
        eyebrow="Piggy Wrapped · Simulated Demo"
        title={`Your savings ${mode === "month" ? "month" : "year"}`}
        description="Every recap, co-contributor, and activity bar is derived only from saved demo transactions."
        action={
          <div className="wrapped-toolbar">
            <div className="wrapped-period-tabs" role="tablist" aria-label="Wrapped period">
              <button type="button" role="tab" aria-selected={mode === "month"} onClick={() => changePeriod(() => setMode("month"))}>Monthly</button>
              <button type="button" role="tab" aria-selected={mode === "year"} onClick={() => changePeriod(() => setMode("year"))}>Yearly</button>
            </div>
            {mode === "month" ? (
              <label className="wrapped-month">
                <span>Month</span>
                <select value={month} onChange={(event) => changePeriod(() => setMonth(event.target.value))}>
                  {monthOptions().map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            ) : (
              <label className="wrapped-month">
                <span>Year</span>
                <select value={year} onChange={(event) => changePeriod(() => setYear(event.target.value))}>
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
          <section className="wrapped-deck" aria-label="Piggy Wrapped slides">
            <article className="wrapped-card" key={`${wrappedKey}-${slide}`}>
              <span className="wrapped-accent" aria-hidden="true">{normalSlides[slide].accent}</span>
              <p>{normalSlides[slide].eyebrow}</p>
              <h2>{normalSlides[slide].title}</h2>
              <span className="wrapped-copy">{normalSlides[slide].copy}</span>
              <small>{slide + 1} / {normalSlides.length}</small>
            </article>
          </section>
          <div className="wrapped-controls">
            <button type="button" className="wrapped-arrow" onClick={() => setSlide((current) => Math.max(0, current - 1))} disabled={slide === 0} aria-label="Previous recap slide">←</button>
            <div className="wrapped-dots" aria-label="Recap slide selection">
              {normalSlides.map((item, index) => (
                <button type="button" key={item.eyebrow} className={index === slide ? "active" : ""} onClick={() => setSlide(index)} aria-label={`Go to slide ${index + 1}`} aria-current={index === slide ? "true" : undefined} />
              ))}
            </div>
            <button type="button" className="wrapped-arrow" onClick={() => setSlide((current) => Math.min(normalSlides.length - 1, current + 1))} disabled={slide === normalSlides.length - 1} aria-label="Next recap slide">→</button>
          </div>
          <div className="wrapped-download-row">
            <div>
              <strong>Simulated Demo summary</strong>
              <span>Download a 1200 × 675 PNG recap card.</span>
            </div>
            <div className="wrapped-actions">
              <button type="button" className="demo-secondary" onClick={replayStory}>Replay Story</button>
              <button type="button" className="demo-primary" onClick={downloadCard}>Download Summary Card</button>
            </div>
          </div>
        </>
      ) : (
        <EmptyState title={`No savings activity ${mode === "month" ? "this month" : "this year"}`} icon="📅">
          This recap is intentionally empty. No historical deposits or withdrawals have been invented, and an empty story will not launch.
        </EmptyState>
      )}

      {storyOpen && (
        <section
          className={`wrapped-story ${storySlides[storySlide].className}`}
          role="dialog"
          aria-modal="true"
          aria-label={`Piggy Wrapped story, screen ${storySlide + 1} of ${storySlides.length}`}
          onClick={handleStageClick}
        >
          <div className="wrapped-story-progress" aria-label={`Story progress ${storySlide + 1} of ${storySlides.length}`}>
            {storySlides.map((item, index) => (
              <span className="wrapped-story-progress-track" key={item.className}>
                <i className={index < storySlide ? "complete" : index === storySlide ? "current" : ""} />
              </span>
            ))}
          </div>
          <div className="wrapped-story-top-actions">
            <span>PIGGY WRAPPED · {label}</span>
            <button type="button" className="story-skip" onClick={finishStory}>Skip</button>
            <button type="button" className="story-close" onClick={finishStory} aria-label="Close story">×</button>
          </div>
          <div className="wrapped-story-stage">
            {storySlides[storySlide].content}
            <span className="story-tap-hint" aria-hidden="true">Tap to continue</span>
          </div>
          <div className="wrapped-story-bottom">
            <button type="button" className="story-nav-button" onClick={() => advanceStory(-1)} disabled={storySlide === 0} aria-label="Previous story screen">←</button>
            <span>{storySlide + 1} / {storySlides.length}</span>
            {storySlide < storySlides.length - 1 ? (
              <button type="button" className="story-nav-button" onClick={() => advanceStory()} aria-label="Next story screen">→</button>
            ) : (
              <span className="story-finish-cue">Your story, saved.</span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

export default PiggyWrappedView;
