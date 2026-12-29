import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader, EmptyState } from "./Common";
import { isAiConfigured, askPiggyAnything } from "../aiService";
import { makeId } from "../demoStore";
import "./AIViews.css";

const suggestedPrompts = [
  "Am I on track?",
  "What was my biggest deposit?",
  "What if I save ₹500/week?",
];

function AskPiggyView({ state, goal, onUpdateChat }) {
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const streamRef = useRef(null);
  const aiConfigured = isAiConfigured();
  const history = useMemo(
    () => (goal ? state.chats[goal.id] || [] : []),
    [goal, state.chats],
  );

  useEffect(() => {
    streamRef.current?.scrollTo({ top: streamRef.current.scrollHeight, behavior: "smooth" });
  }, [history, isLoading]);

  const sendMessage = async (promptText) => {
    const prompt = String(promptText ?? input).trim();
    if (!prompt || !goal || isLoading) return;
    setInput("");
    setError("");
    const userMessage = {
      id: makeId("message"),
      role: "user",
      text: prompt,
      timestamp: new Date().toISOString(),
    };
    onUpdateChat(goal.id, [...history, userMessage]);
    setIsLoading(true);

    try {
      const result = await askPiggyAnything(goal, prompt, history);
      onUpdateChat(goal.id, [
        ...(history.concat(userMessage)),
        {
          id: makeId("message"),
          role: "piggy",
          text: result.answer,
          timestamp: result.generatedAt || new Date().toISOString(),
        },
      ]);
    } catch (sendError) {
      setError(sendError.message);
      onUpdateChat(goal.id, [
        ...history,
        userMessage,
        {
          id: makeId("message"),
          role: "error",
          text: sendError.message,
          prompt,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const retryFailed = async (failedMessage) => {
    if (isLoading || !goal) return;
    const failedIndex = history.findIndex((message) => message.id === failedMessage.id);
    const cleaned = history.filter((message, index) => (
      message.id !== failedMessage.id &&
      !(message.role === "user" && message.text === failedMessage.prompt && index < failedIndex && index >= failedIndex - 2)
    ));
    onUpdateChat(goal.id, cleaned);
    setError("");
    const prompt = failedMessage.prompt;
    const userMessage = {
      id: makeId("message"),
      role: "user",
      text: prompt,
      timestamp: new Date().toISOString(),
    };
    onUpdateChat(goal.id, [...cleaned, userMessage]);
    setIsLoading(true);
    try {
      const result = await askPiggyAnything(goal, prompt, cleaned);
      onUpdateChat(goal.id, [
        ...cleaned,
        userMessage,
        {
          id: makeId("message"),
          role: "piggy",
          text: result.answer,
          timestamp: result.generatedAt || new Date().toISOString(),
        },
      ]);
    } catch (retryError) {
      setError(retryError.message);
      onUpdateChat(goal.id, [
        ...cleaned,
        userMessage,
        {
          id: makeId("message"),
          role: "error",
          text: retryError.message,
          prompt,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!goal) {
    return <EmptyState title="Choose a goal" icon="🐷">Ask Piggy needs an active simulated goal.</EmptyState>;
  }

  return (
    <div className="demo-view ai-view">
      <PageHeader eyebrow="Ask Piggy" title="A conversation about this goal" description={`Piggy can only discuss the simulated data for ${goal.name}. It cannot execute real transactions.`} />

      {!aiConfigured && (
        <div className="ai-banner" role="status">
          <strong>AI setup needed</strong>
          <span>Add VITE_FIREBASE_* values and configure Firebase/OpenAI to enable live answers.</span>
        </div>
      )}

      <section className="chat-window">
        <div className="chat-stream" ref={streamRef} aria-live="polite">
          {history.length === 0 && (
            <article className="chat-message piggy-message">
              <strong>Piggy</strong>
              <p>Oink! Ask me about this goal, the latest contributions, or a realistic savings pace.</p>
              <time>{new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</time>
            </article>
          )}
          {history.map((message) => (
            <article key={message.id} className={`chat-message ${message.role === "user" ? "user-message" : message.role === "error" ? "chat-error-message" : "piggy-message"}`}>
              <strong>{message.role === "user" ? "You" : message.role === "error" ? "Delivery issue" : "Piggy"}</strong>
              <p>{message.text}</p>
              <time>{new Date(message.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</time>
              {message.role === "error" && (
                <button type="button" className="chat-retry" onClick={() => retryFailed(message)}>Retry</button>
              )}
            </article>
          ))}
          {isLoading && (
            <article className="chat-message piggy-message chat-loading" role="status">
              <strong>Piggy</strong>
              <p><span /> <span /> <span /></p>
            </article>
          )}
        </div>

        {error && <p className="chat-error-note" role="alert">{error}</p>}

        <div className="suggested-prompts" aria-label="Suggested questions">
          {suggestedPrompts.map((prompt) => (
            <button type="button" key={prompt} onClick={() => sendMessage(prompt)} disabled={isLoading || !aiConfigured}>{prompt}</button>
          ))}
        </div>

        <div className="chat-composer">
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendMessage();
              }
            }}
            rows="2"
            placeholder={aiConfigured ? "Ask about your savings…" : "AI setup is required"}
            disabled={!aiConfigured || isLoading}
          />
          <button type="button" onClick={() => sendMessage()} disabled={!input.trim() || isLoading || !aiConfigured}>Send</button>
        </div>
      </section>
    </div>
  );
}

export default AskPiggyView;
