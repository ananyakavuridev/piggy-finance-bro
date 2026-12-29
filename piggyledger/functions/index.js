const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { OpenAI } = require("openai");

let openai;
/**
 * Safely initializes OpenAI only when needed to prevent global initialization crashes
 */
function getOpenAIClient() {
  if (!openai) {
    if (!process.env.OPENAI_API_KEY) {
      throw new HttpsError("failed-precondition", "The server environment is missing the OPENAI_API_KEY configuration variable.");
    }
    openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY, 
    });
  }
  return openai;
}

function buildFactSheet(piggyData, suppliedFactSheet) {
  const transactions = Array.isArray(piggyData.transactions)
    ? piggyData.transactions
    : Array.isArray(piggyData.logs)
      ? piggyData.logs
      : [];
  const goalTransactions = transactions
    .slice()
    .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
  const deposits = goalTransactions.filter(transaction => transaction.type === "deposit");
  const withdrawals = goalTransactions.filter(transaction => transaction.type === "withdraw");
  const currentSaved = Math.max(0, Number(piggyData.savedAmount) || 0);
  const target = Math.max(0, Number(piggyData.goal) || 0);
  const remaining = Math.max(0, target - currentSaved);
  const percentComplete = target > 0 ? Math.min(100, Math.max(0, (currentSaved / target) * 100)) : 0;

  const formatTransactions = (items) => items
    .slice(0, 5)
    .map(item => `${item.user || "Demo user"} ₹${Number(item.amount) || 0}${item.description || item.note ? ` (${item.description || item.note})` : ""}`)
    .join("; ");

  return {
    goalName: piggyData.name || suppliedFactSheet?.goalName || "Savings goal",
    goalType: piggyData.type || suppliedFactSheet?.goalType || "Solo",
    currentSaved,
    target,
    remaining,
    percentComplete: Math.round(percentComplete * 10) / 10,
    recentDeposits: formatTransactions(deposits) || "None",
    recentWithdrawals: formatTransactions(withdrawals) || "None",
    biggestContribution: deposits.reduce((largest, item) => Math.max(largest, Number(item.amount) || 0), 0),
    members: Array.isArray(piggyData.members) ? piggyData.members.join(", ") : "Solo member",
  };
}

/**
 * 📬 GENERATE PROGRESS SUMMARY LETTER
 */
exports.generatePiggyLetter = onCall({ secrets: ["OPENAI_API_KEY"] }, async (request) => {
  const piggyData = request.data?.piggy || request.data?.activePiggy || null;
  const suppliedFactSheet = request.data?.factSheet || null;
  if (!piggyData || typeof piggyData !== "object") {
    throw new HttpsError("invalid-argument", "Provide a valid savings goal in the piggy field.");
  }

  const factSheet = buildFactSheet(piggyData, suppliedFactSheet);
  const prompt = `Write a warm, concise PiggyLetter for a simulated PiggyLedger savings goal.

STRICT FACT SHEET - USE ONLY THESE VALUES:
Goal: ${factSheet.goalName}
Mode: ${factSheet.goalType}
Current saved: ₹${factSheet.currentSaved}
Target: ₹${factSheet.target}
Remaining: ₹${factSheet.remaining}
Progress: ${factSheet.percentComplete}%
Biggest contribution: ₹${factSheet.biggestContribution}
Recent deposits: ${factSheet.recentDeposits || "None"}
Recent withdrawals: ${factSheet.recentWithdrawals || "None"}
Group members: ${factSheet.members || "Solo member"}

Return exactly 3 short paragraphs:
1. A playful greeting and exact progress summary.
2. Celebration of meaningful milestones only when supported by the fact sheet.
3. One contextual, encouraging suggestion using the remaining amount.

Do not invent transactions, balances, streaks, dates, or achievements. Keep it under 130 words.`;

  try {
    const client = getOpenAIClient();
    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
    });
    const letter = completion.choices?.[0]?.message?.content?.trim();
    if (!letter) throw new HttpsError("internal", "OpenAI returned an empty Piggy Letter.");
    return { letter, generatedAt: new Date().toISOString() };
  } catch (error) {
    console.error("OpenAI call failed:", error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "Failed to communicate with OpenAI engine.");
  }
});

/**
 * 💬 🐷 RETRO MESSENGER CONVERSATION AGENT
 */
exports.askPiggyAnything = onCall({ secrets: ["OPENAI_API_KEY"] }, async (request) => {
  const { piggy, prompt: userPrompt, history } = request.data || {};
  
  if (!piggy || !userPrompt) {
    throw new HttpsError("invalid-argument", "The function must be called with an object containing both 'piggy' and 'prompt'.");
  }
  if (typeof userPrompt !== "string" || userPrompt.trim().length === 0 || userPrompt.length > 2000) {
    throw new HttpsError("invalid-argument", "The prompt must contain 1–2000 characters.");
  }

  const factSheet = buildFactSheet(piggy);
  const fullHistoryDump = (piggy.transactions || piggy.logs || [])
    .filter(log => log && ["deposit", "withdraw", "fund"].includes(log.type))
    .slice(0, 20)
    .map(log => `[${log.timestamp || "unknown date"}] ${log.user || "Demo user"}: ${log.type} ₹${Number(log.amount) || 0} (${log.description || log.note || "No description"})`)
    .join("\n");
  const boundedHistory = Array.isArray(history)
    ? history
      .filter(message => message && ["user", "assistant"].includes(message.role) && typeof message.content === "string")
      .slice(-10)
      .map(message => ({
        role: message.role,
        content: message.content.slice(0, 1500),
      }))
    : [];

  const systemInstructions = `
    You are "Piggy", a helpful, witty, and intelligent 90s retro desktop virtual pet assistant living inside a savings piggy bank software application.
    
    Your goal is to answer specific user questions about their budget allocations, timeline forecasts, leaderboards, or metrics using ONLY the telemetry data file provided below.
    
    --- ACCOUNT SNAPSHOT TELEMETRY ---
    Vault Workspace Title: ${factSheet.goalName}
    Vault Architecture Type: ${factSheet.goalType}
    Financial Saving Goal Target: ₹${factSheet.target}
    Current Combined Ledger Balance: ₹${factSheet.currentSaved}
    Remaining: ₹${factSheet.remaining}
    Progress: ${factSheet.percentComplete}%
    Biggest contribution: ₹${factSheet.biggestContribution}
    Registered Team Members/Contributors: ${factSheet.members || "Owner only"}
    
    --- COMPLETE HISTORICAL TRANSACTION LOG SHEET ---
    ${fullHistoryDump || "No financial actions have been logged yet on this sheet."}
    ----------------------------------
    
    RULES FOR RESPONSES:
    1. Be concise, scannable, and extremely punchy (keep under 3-4 short sentences).
    2. Maintain a cute desktop mascot personality (use occasional oinks, 🐷, or coin emojis).
    3. Calculate data cleanly based on logs (e.g., if asked who contributed most, verify individual deposit logs).
    4. If the user asks a tracking question (like reaching a goal by a certain month), use basic estimation reasoning based on the current balance vs target.
  `;

  try {
    const client = getOpenAIClient();
    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemInstructions },
        ...boundedHistory,
        { role: "user", content: userPrompt }
      ],
      temperature: 0.5,
    });
    const answer = completion.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new HttpsError("internal", "OpenAI returned an empty chat response.");
    return { answer, generatedAt: new Date().toISOString() };
  } catch (error) {
    console.error("OpenAI Chat Engine execution crashed:", error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "The chat engine was unable to parse a response.");
  }
});