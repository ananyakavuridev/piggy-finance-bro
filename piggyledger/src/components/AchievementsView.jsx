import { useEffect, useMemo, useRef, useState } from "react";
import { getAchievements } from "../finance";
import "./AchievementsView.css";

function AchievementsView({ state }) {
  const achievements = useMemo(() => getAchievements(state), [state]);
  const previous = useRef(new Set(achievements.filter((item) => item.unlocked).map((item) => item.id)));
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const unlocked = new Set(achievements.filter((item) => item.unlocked).map((item) => item.id));
    const newlyUnlocked = achievements.find((item) => unlocked.has(item.id) && !previous.current.has(item.id));
    previous.current = unlocked;
    if (newlyUnlocked) {
      setToast(newlyUnlocked);
      const timer = window.setTimeout(() => setToast(null), 3800);
      return () => window.clearTimeout(timer);
    }
  }, [achievements]);

  return (
    <>
      {toast && (
        <div className="achievement-toast" role="status">
          <span aria-hidden="true">{toast.icon}</span>
          <div><small>Achievement unlocked</small><strong>{toast.title}</strong></div>
        </div>
      )}
      <div className="achievements-grid">
        {achievements.map((achievement) => (
          <article key={achievement.id} className={`achievement-card ${achievement.unlocked ? "is-unlocked" : "is-locked"}`}>
            <span className="achievement-icon" aria-hidden="true">{achievement.icon}</span>
            <div>
              <small>{achievement.unlocked ? "Unlocked" : "Locked"}</small>
              <h2>{achievement.title}</h2>
              <p>{achievement.description}</p>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export default AchievementsView;
