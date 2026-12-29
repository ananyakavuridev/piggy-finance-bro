import { getPiggyStage, goalProgress } from "../finance";
import "./EvolvingPiggy.css";

function EvolvingPiggy({ goal, reaction = null, celebrationKey = 0 }) {
  const progress = goalProgress(goal);
  const stage = getPiggyStage(progress);
  const stageScale = 0.82 + stage.stage * 0.045;

  return (
    <section className={`evolving-pig stage-${stage.stage}`} aria-label={`Piggy stage ${stage.stage}: ${stage.label}`}>
      <div className="piggy-reaction" role="status">{reaction || stage.message}</div>
      <div
        className={`piggy-celebration ${celebrationKey ? "is-celebrating" : ""}`}
        key={celebrationKey}
        aria-hidden="true"
      >
        <span className="piggy-coin coin-one">＋</span>
        <span className="piggy-coin coin-two">✦</span>
        <span className="piggy-coin coin-three">●</span>
        <span className="piggy-shadow" />
        <div className="piggy-art" style={{ "--piggy-scale": stageScale }}>
          <svg viewBox="0 0 260 220">
          <ellipse cx="130" cy="198" rx="82" ry="12" fill="#d9b9b0" opacity=".55" />
          <circle cx="130" cy="125" r="84" fill="#ff9eb0" stroke="#29252a" strokeWidth="7" />
          <circle cx="80" cy="58" r="38" fill="#ff9eb0" stroke="#29252a" strokeWidth="7" />
          <circle cx="180" cy="58" r="38" fill="#ff9eb0" stroke="#29252a" strokeWidth="7" />
          <circle cx="108" cy="115" r="5" fill="#29252a" />
          <circle cx="152" cy="115" r="5" fill="#29252a" />
          <ellipse cx="130" cy="143" rx="30" ry="20" fill="#ffdce4" stroke="#29252a" strokeWidth="5" />
          <circle cx="122" cy="143" r="4" fill="#29252a" />
          <circle cx="138" cy="143" r="4" fill="#29252a" />
          <rect x="70" y="80" width="120" height="12" rx="6" fill="#29252a" />
          <rect x="82" y="64" width="96" height="29" rx="10" fill="#ffcbd4" stroke="#29252a" strokeWidth="5" />
          {stage.stage >= 3 && <circle cx="130" cy="66" r="8" fill="#ffe08a" stroke="#29252a" strokeWidth="3" />}
          {stage.stage >= 4 && <path d="M52 143c-28 8-31 38-5 48M208 143c28 8 31 38 5 48" fill="none" stroke="#29252a" strokeWidth="7" strokeLinecap="round" />}
          </svg>
        </div>
      </div>
      <div className="piggy-stage-copy">
        <span>Stage {stage.stage} · {stage.mood}</span>
        <strong>{stage.label}</strong>
      </div>
    </section>
  );
}

export default EvolvingPiggy;
