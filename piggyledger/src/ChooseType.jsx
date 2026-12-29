import { useEffect } from "react";
import "./ChooseType.css";

const modes = [
  { id: "Solo", icon: "◉", title: "Solo", copy: "One goal. One clear plan. Built around your pace." },
  { id: "Family", icon: "♥", title: "Family", copy: "Parent and child roles with simulated approval requests." },
  { id: "Friends", icon: "◎", title: "Friends", copy: "Create a shared goal and track each member’s contributions." },
  { id: "Community / Cause", icon: "✚", title: "Community / Cause", copy: "Organize a cause drive with a simulated trust and dual-control review." },
];

function ChooseType({ onSelectType, onBack, allowedTypes = null }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onBack?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onBack]);

  const visibleModes = allowedTypes ? modes.filter((mode) => allowedTypes.includes(mode.id)) : modes;

  return (
    <main className="mode-page">
      <section className="mode-window">
        <button type="button" className="mode-back" onClick={onBack}>← Back</button>
        <p className="mode-kicker">Choose a saving space</p>
        <h1>Who are you saving with?</h1>
        <p className="mode-subtitle">Every mode is a local, clearly labelled simulation.</p>
        <div className="mode-grid">
          {visibleModes.map((mode) => (
            <button key={mode.id} type="button" className="mode-card" onClick={() => onSelectType(mode.id)}>
              <span className="mode-card-icon" aria-hidden="true">{mode.icon}</span>
              <strong>{mode.title}</strong>
              <span>{mode.copy}</span>
              <b aria-hidden="true">Choose →</b>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

export default ChooseType;
