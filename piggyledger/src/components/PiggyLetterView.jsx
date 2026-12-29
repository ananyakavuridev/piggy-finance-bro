import { useState } from "react";
import { PageHeader, EmptyState } from "./Common";
import { getGoalFactSheet } from "../finance";
import { isAiConfigured, fetchPiggyLetter } from "../aiService";
import { makeId } from "../demoStore";
import "./AIViews.css";

function PiggyLetterView({ state, goal, onSaveLetter }) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [openLetterId, setOpenLetterId] = useState(null);
  const aiConfigured = isAiConfigured();
  const savedLetters = state.letters.filter((letter) => !goal || letter.goalId === goal.id);
  const openLetter = savedLetters.find((letter) => letter.id === openLetterId) || null;

  const generateLetter = async () => {
    if (!goal) return;
    setIsLoading(true);
    setError("");
    try {
      const factSheet = getGoalFactSheet(state, goal);
      const result = await fetchPiggyLetter(goal, factSheet);
      const saved = {
        id: makeId("letter"),
        goalId: goal.id,
        goalName: goal.name,
        content: result.letter,
        generatedAt: result.generatedAt || new Date().toISOString(),
      };
      onSaveLetter(saved);
      setOpenLetterId(saved.id);
    } catch (generationError) {
      setError(generationError.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="demo-view ai-view">
      <PageHeader eyebrow="Mailbox" title="Piggy Letter" description="A real-time summary of this goal, written from your simulated savings data." />

      {!aiConfigured && (
        <div className="ai-banner" role="status">
          <strong>AI setup needed</strong>
          <span>Add VITE_FIREBASE_* values to enable this feature. No letter will be represented as AI output until Firebase and OpenAI are configured.</span>
        </div>
      )}

      {goal ? (
        <div className="letter-layout">
          <section className="letter-actions">
            <div className="letter-seal" aria-hidden="true">✦</div>
            <h2>{goal.name}</h2>
            <p>{openLetter ? `Saved ${new Date(openLetter.generatedAt).toLocaleString("en-IN")}` : "Generate a note from the current goal fact sheet."}</p>
            <button type="button" className="demo-primary" onClick={generateLetter} disabled={isLoading || !aiConfigured}>
              {isLoading ? "Piggy is writing…" : openLetter ? "Regenerate letter" : "Generate letter"}
            </button>
            {openLetter && <button type="button" className="demo-secondary" onClick={() => setOpenLetterId(null)}>Close letter</button>}
          </section>

          <section className="letter-reading">
            {isLoading && <div className="ai-loading" role="status"><span /> Piggy is sorting real savings facts…</div>}
            {!isLoading && error && (
              <div className="ai-error" role="alert">
                <strong>Letter generation failed</strong>
                <p>{error}</p>
                <button type="button" className="demo-secondary" onClick={generateLetter}>Retry</button>
              </div>
            )}
            {!isLoading && !error && openLetter && (
              <article className="paper-letter">
                <span className="letter-date">{new Date(openLetter.generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                <p>{openLetter.content}</p>
              </article>
            )}
            {!isLoading && !error && !openLetter && (
              <EmptyState title="No letter open" icon="✉">Choose Generate letter to create or regenerate the Piggy Letter.</EmptyState>
            )}
          </section>
        </div>
      ) : (
        <EmptyState title="Choose a goal" icon="🐷">A Piggy Letter needs an active savings goal.</EmptyState>
      )}

      <section className="saved-letters">
        <h2>Saved Letters</h2>
        {savedLetters.length ? savedLetters.map((letter) => (
          <button type="button" key={letter.id} onClick={() => setOpenLetterId(letter.id)}>
            <span>✉</span>
            <div><strong>{letter.goalName}</strong><small>{new Date(letter.generatedAt).toLocaleString("en-IN")}</small></div>
          </button>
        )) : <p>No saved letters for this goal yet.</p>}
      </section>
    </div>
  );
}

export default PiggyLetterView;
