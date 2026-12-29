import "./LandingPage.css";
import pigGif from "./assets/pig.gif";
import { currency, goalProgress } from "./finance";

const modes = [
  { title: "Solo", icon: "◉", copy: "Give one personal goal a clear plan." },
  { title: "Family", icon: "♥", copy: "Save together with simple parent and child roles." },
  { title: "Friends", icon: "◎", copy: "Track every member of a shared adventure." },
  { title: "Community / Cause", icon: "✦", copy: "Coordinate a cause with demo-only dual-control requests." },
];

function LandingPage({ onStart, state }) {
  const previewGoal = state.goals.find((goal) => !goal.closed) || state.goals[0];
  return (
    <main className="landing-page">
      <section className="landing-copy">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">P</span>
          <span>PiggyLedger</span>
          <span className="demo-chip">Simulated Demo</span>
        </div>
        <p className="landing-kicker">Your savings story, with a little oink.</p>
        <h1>Turn spare coins into <em>real progress.</em></h1>
        <p className="landing-lede">
          Create visual goals, track every contribution, and let Piggy keep your saving journey moving.
          No account or real money required.
        </p>
        <button type="button" className="landing-primary" onClick={onStart}>
          Start Saving <span aria-hidden="true">→</span>
        </button>
      </section>

      <aside className="landing-preview" aria-label="PiggyLedger preview">
        <div className="preview-window">
          <div className="preview-titlebar">
            <span>PiggyLedger.exe</span>
            <span aria-hidden="true">— □ ×</span>
          </div>
          <div className="preview-body">
            <div className="preview-pig">
              <img src={pigGif} alt="Piggy mascot" />
              <span>Stage 3 · Midway hero</span>
            </div>
            <div className="preview-progress">
              {previewGoal ? <>
                <span>{previewGoal.name} · Simulated Demo</span>
                <strong>{currency(previewGoal.savedAmount)} / {currency(previewGoal.goal)}</strong>
                <div><i style={{ width: `${goalProgress(previewGoal)}%` }} /></div>
              </> : <span>No demo goal yet</span>}
            </div>
            <div className="preview-ai">
              <span>✦</span>
              <p><strong>Piggy Letter</strong><br />AI summaries use your demo progress when connected.</p>
            </div>
          </div>
        </div>
      </aside>

      <section className="mode-overview" aria-label="Savings modes">
        {modes.map((mode) => (
          <article key={mode.title}>
            <span className="mode-icon" aria-hidden="true">{mode.icon}</span>
            <div>
              <h2>{mode.title}</h2>
              <p>{mode.copy}</p>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}

export default LandingPage;
