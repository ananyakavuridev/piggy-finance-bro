import { useMemo, useState } from "react";
import { currency, getCurrentWeeklyPace, projectSavingsAtWeek, simulateSavings, todayISO } from "../finance";
import { Field } from "./Common";
import "./SavingsSimulator.css";

function SavingsSimulator({ goals, transactions }) {
  const [goalId, setGoalId] = useState(goals[0]?.id || "");
  const [weekly, setWeekly] = useState("500");
  const [monthly, setMonthly] = useState("2200");
  const [targetDate, setTargetDate] = useState(() => {
    const today = todayISO();
    return goals[0]?.date && goals[0].date >= today ? goals[0].date : today;
  });
  const [minimumDate] = useState(todayISO());
  const goal = goals.find((item) => item.id === goalId) || goals[0];
  const currentPace = getCurrentWeeklyPace(transactions, goal?.id);

  const weeklyResult = useMemo(() => simulateSavings({
    currentSaved: goal?.savedAmount,
    goalAmount: goal?.goal,
    weeklyContribution: Number(weekly),
    targetDate,
  }), [goal, weekly, targetDate]);

  const monthlyResult = useMemo(() => simulateSavings({
    currentSaved: goal?.savedAmount,
    goalAmount: goal?.goal,
    weeklyContribution: Number(monthly) / 4.345,
    targetDate,
  }), [goal, monthly, targetDate]);

  if (!goal) {
    return <p>Create a savings goal to run a simulation.</p>;
  }

  const dateText = (date) => date ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Choose a pace";
  const remaining = Math.max(0, goal.goal - goal.savedAmount);
  const paceValues = [currentPace, Number(weekly) || 0, (Number(monthly) || 0) / 4.345].filter((value) => value > 0);
  const horizonWeeks = Math.max(4, Math.min(52, ...paceValues.map((pace) => Math.ceil(remaining / pace))));
  const chartPoints = (pace) => Array.from({ length: 9 }, (_, index) => {
    const week = horizonWeeks * index / 8;
    const x = 42 + (456 * index / 8);
    const amount = projectSavingsAtWeek({
      currentSaved: goal.savedAmount,
      goalAmount: goal.goal,
      weeklyContribution: pace,
      week,
    });
    const y = 184 - (amount / Math.max(1, goal.goal)) * 145;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="simulator-grid">
      <section className="simulator-controls">
        <Field label="Goal">
          <select id="simulator-goal" value={goalId} onChange={(event) => setGoalId(event.target.value)}>
            {goals.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
        <Field label="Weekly contribution (₹)" type="number" min="0" step="1" value={weekly} onChange={(event) => setWeekly(event.target.value)} />
        <Field label="Monthly contribution (₹)" type="number" min="0" step="1" value={monthly} onChange={(event) => setMonthly(event.target.value)} />
        <Field label="Target date" type="date" min={minimumDate} value={targetDate} onChange={(event) => setTargetDate(event.target.value)} />
        <p className="simulator-note">Simulation only. These values do not change balances.</p>
      </section>

      <section className="pace-comparison" aria-label="Savings pace comparison">
        <article>
          <span>Weekly pace</span>
          <strong>{currency(Number(weekly) || 0)} / week</strong>
          <p>{weeklyResult.weeksNeeded === null ? "Add a weekly pace" : `${weeklyResult.weeksNeeded} weeks`} to reach the goal.</p>
          <small>{dateText(weeklyResult.estimatedDate)}</small>
        </article>
        <article>
          <span>Monthly pace</span>
          <strong>{currency(Number(monthly) || 0)} / month</strong>
          <p>{monthlyResult.weeksNeeded === null ? "Add a monthly pace" : `${monthlyResult.weeksNeeded} weeks`} to reach the goal.</p>
          <small>{dateText(monthlyResult.estimatedDate)}</small>
        </article>
        <article>
          <span>Target-date pace</span>
          <strong>{weeklyResult.requiredWeekly === null ? "Not available" : `${currency(requiredWeeklyRounded(weeklyResult.requiredWeekly))} / week`}</strong>
          <p>Needed to finish by the selected date.</p>
        </article>
      </section>
      <section className="projection-panel">
        <div className="projection-heading">
          <div>
            <h2>Projected path · Simulated Demo</h2>
            <p>Current saved amount: {currency(goal.savedAmount)} · Goal line: {currency(goal.goal)}</p>
          </div>
          <span>First {horizonWeeks} weeks</span>
        </div>
        <svg className="projection-chart" viewBox="0 0 520 220" role="img" aria-label={`Projected savings paths for ${goal.name}; current pace, proposed weekly pace, and proposed monthly pace compared with the goal line`}>
          {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
            const y = 184 - fraction * 145;
            return <line key={fraction} x1="42" x2="498" y1={y} y2={y} className="projection-gridline" />;
          })}
          <line x1="42" x2="498" y1="39" y2="39" className="projection-goal-line" />
          <polyline points={chartPoints(currentPace)} className="projection-current" />
          <polyline points={chartPoints(Number(weekly) || 0)} className="projection-weekly" />
          <polyline points={chartPoints((Number(monthly) || 0) / 4.345)} className="projection-monthly" />
          <text x="42" y="211">Now</text>
          <text x="498" y="211" textAnchor="end">Week {horizonWeeks}</text>
          <text x="498" y="31" textAnchor="end">Goal</text>
        </svg>
        <div className="projection-legend">
          <span><i className="legend-current" />Current pace ({currency(currentPace)} / week)</span>
          <span><i className="legend-weekly" />Proposed weekly</span>
          <span><i className="legend-monthly" />Proposed monthly</span>
          <span><i className="legend-goal" />Goal line</span>
        </div>
      </section>
    </div>
  );
}

function requiredWeeklyRounded(value) {
  return Number.isFinite(value) ? Math.ceil(value) : 0;
}

export default SavingsSimulator;
