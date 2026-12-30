export function currency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(Number(amount)) ? Number(amount) : 0);
}

export function todayISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isValidGoalDate(date, today = todayISO()) {
  return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today;
}

export function getDemoUserId(name) {
  const slug = String(name || "demo-user").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `demo-user-${slug || "unknown"}`;
}

export function shortDate(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp.length === 10 ? `${timestamp}T12:00:00` : timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function goalProgress(goal) {
  const saved = Number(goal?.savedAmount) || 0;
  const target = Number(goal?.goal) || 0;
  if (target <= 0) return 0;
  return Math.min(100, Math.max(0, (saved / target) * 100));
}

export function isGoalOverdue(goal, now = new Date()) {
  if (!goal?.date || goal.closed || goalProgress(goal) >= 100) return false;
  return goal.date < todayISO(now);
}

export function getGoalStatus(goal, now = new Date()) {
  if (Number(goal?.goal) > 0 && goalProgress(goal) >= 100) {
    return { id: "completed", label: "Completed" };
  }
  if (isGoalOverdue(goal, now)) {
    return { id: "overdue", label: "Needs attention" };
  }
  return { id: "on-track", label: "On track" };
}

function getActiveGoalMemberNames(goal) {
  const names = Array.isArray(goal?.members) ? goal.members : [];
  const acceptedNames = (goal?.memberRecords || [])
    .filter((member) => member.status === "accepted" && member.name)
    .map((member) => member.name);
  const activeNames = acceptedNames.length
    ? names.filter((name) => acceptedNames.some((accepted) => accepted.toLowerCase() === name.toLowerCase()))
    : names;
  return [...new Set(activeNames.map((name) => String(name).trim()).filter(Boolean))];
}

export function getEligibleApprovalVoters(goal, {
  requesterId = null,
  requesterRole = null,
  familyRoster = [],
} = {}) {
  let names;
  if (goal?.type === "Community / Cause") {
    names = [...new Set((goal.community?.admins || []).filter(Boolean))];
  } else if (goal?.type === "Family" && requesterRole === "child") {
    names = familyRoster
      .filter((member) => member.role === "parent" && member.status === "accepted")
      .map((member) => member.name);
  } else {
    names = getActiveGoalMemberNames(goal);
  }

  const seenIds = new Set();
  return names
    .map((name) => ({ id: getDemoUserId(name), name }))
    .filter((member) => {
      if (!member.name || member.id === requesterId || seenIds.has(member.id)) return false;
      seenIds.add(member.id);
      return true;
    });
}

export function getRequiredApprovals(goal, requesterId = null, requesterRole = null) {
  if (goal?.type === "Community / Cause") return 2;
  if (goal?.type === "Family" && requesterRole === "child") return 1;

  const activeMembers = getActiveGoalMemberNames(goal).map((name) => getDemoUserId(name));
  const otherCount = activeMembers.filter((id) => !requesterId || id !== requesterId).length;
  let memberCount = activeMembers.length;
  if (requesterId && activeMembers.includes(requesterId) && otherCount >= 2) memberCount -= 1;
  const strictMajority = Math.floor(memberCount / 2) + 1;
  return Math.max(1, Math.min(strictMajority, otherCount || activeMembers.length));
}

export function isCommunityAdmin(goal, profile) {
  if (goal?.type !== "Community / Cause" || !profile) return false;
  const profileId = typeof profile === "string" ? profile : profile.id;
  const profileName = typeof profile === "string" ? profile : profile.name;
  const adminIds = goal.community?.adminIds || (goal.community?.admins || []).map(getDemoUserId);
  return adminIds.includes(profileId) ||
    (profileName && (goal.community?.admins || []).includes(profileName));
}

export function getHomeUrgencyNudges(goals = [], now = new Date()) {
  const today = todayISO(now);
  const todayParts = today.split("-").map(Number);
  const todayUtc = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);
  const nudges = [];

  for (const goal of Array.isArray(goals) ? goals : []) {
    const progress = goalProgress(goal);
    if (goal.closed || progress >= 100 || Number(goal.goal) <= 0) continue;

    if (goal.date && goal.date < today) {
      nudges.push({ type: "overdue", goal, remaining: Math.max(0, Number(goal.goal) - Number(goal.savedAmount || 0)) });
      continue;
    }

    if (goal.date) {
      const [year, month, day] = goal.date.split("-").map(Number);
      const daysRemaining = Math.round((Date.UTC(year, month - 1, day) - todayUtc) / 86400000);
      if (daysRemaining >= 0 && daysRemaining <= 7) {
        nudges.push({ type: "deadline-near", goal, daysRemaining });
        continue;
      }
    }

    if (progress >= 80) {
      nudges.push({
        type: "almost-there",
        goal,
        remaining: Math.max(0, Number(goal.goal) - Number(goal.savedAmount || 0)),
      });
    }
  }

  const priority = { overdue: 0, "deadline-near": 1, "almost-there": 2 };
  return nudges.sort((first, second) =>
    priority[first.type] - priority[second.type] ||
    (first.daysRemaining ?? 0) - (second.daysRemaining ?? 0));
}

export const DEMO_TRANSACTION_CAP = 50000;

export function getAmlReviewFlag(state, { type, amount, user, userId, goalId, timestamp = new Date().toISOString() }) {
  if (type !== "withdraw") return null;
  const goal = state?.goals?.find((item) => item.id === goalId);
  if (!goal || !["Family", "Friends", "Community / Cause"].includes(goal.type)) return null;
  const currentTime = new Date(timestamp).getTime();
  if (Number.isNaN(currentTime)) return null;
  const sameDayDeposit = state.transactions.find((transaction) => {
    if (transaction.type !== "deposit" || transaction.goalId !== goalId) return false;
    if (userId && transaction.userId ? transaction.userId !== userId : transaction.user !== user) return false;
    const depositTime = new Date(transaction.timestamp).getTime();
    if (Number.isNaN(depositTime) || Math.abs(currentTime - depositTime) > 24 * 60 * 60 * 1000) return false;
    const depositAmount = Number(transaction.amount);
    const withdrawalAmount = Number(amount);
    return depositAmount > 0 && withdrawalAmount > 0 &&
      Math.abs(depositAmount - withdrawalAmount) <= Math.max(1, depositAmount * 0.2);
  });
  return sameDayDeposit
    ? {
      code: "rapid-layering",
      label: "Review Flag",
      message: "Similar deposit and withdrawal amounts occurred within 24 hours. Simulated Demo review only.",
    }
    : null;
}

export function getCurrentWeeklyPace(transactions = [], goalId, now = new Date()) {
  const windowStart = now.getTime() - 28 * 24 * 60 * 60 * 1000;
  const net = transactions
    .filter((transaction) => transaction.goalId === goalId &&
      ["deposit", "withdraw"].includes(transaction.type))
    .filter((transaction) => {
      const time = new Date(transaction.timestamp).getTime();
      return Number.isFinite(time) && time >= windowStart && time <= now.getTime();
    })
    .reduce((sum, transaction) => sum + (transaction.type === "deposit" ? 1 : -1) * Number(transaction.amount || 0), 0);
  return Math.max(0, net / 4);
}

export function projectSavingsAtWeek({ currentSaved, goalAmount, weeklyContribution, week }) {
  const saved = Math.max(0, Number(currentSaved) || 0);
  const target = Math.max(0, Number(goalAmount) || 0);
  const pace = Math.max(0, Number(weeklyContribution) || 0);
  return Math.min(target, saved + pace * Math.max(0, Number(week) || 0));
}

export function getPiggyStage(progressPercent) {
  const progress = Math.min(100, Math.max(0, Number(progressPercent) || 0));
  if (progress >= 100) {
    return { stage: 5, label: "Goal achieved", mood: "triumphant", message: "We reached the finish line together. Every coin earned this moment." };
  }
  if (progress >= 75) {
    return { stage: 4, label: "Nearly there", mood: "excited", message: "The final stretch is close. Keep the momentum without rushing." };
  }
  if (progress >= 50) {
    return { stage: 3, label: "Midway hero", mood: "proud", message: "You are halfway past the hard beginning. Your saving rhythm is working." };
  }
  if (progress >= 25) {
    return { stage: 2, label: "Growing steadily", mood: "curious", message: "The goal is taking shape. A small, steady contribution goes a long way." };
  }
  return { stage: 1, label: "Little by little", mood: "encouraging", message: "The first coins are in place. Every contribution makes the goal feel real." };
}

export function simulateSavings({ currentSaved = 0, goalAmount = 0, weeklyContribution = 0, targetDate = null }) {
  const saved = Math.max(0, Number(currentSaved) || 0);
  const target = Math.max(0, Number(goalAmount) || 0);
  const weekly = Math.max(0, Number(weeklyContribution) || 0);
  const remaining = Math.max(0, target - saved);

  if (remaining === 0) {
    return { remaining: 0, weeksNeeded: 0, estimatedDate: new Date(), requiredWeekly: 0 };
  }

  const weeksNeeded = weekly > 0 ? Math.ceil(remaining / weekly) : null;
  let estimatedDate = null;
  if (weeksNeeded !== null) {
    estimatedDate = new Date();
    estimatedDate.setHours(12, 0, 0, 0);
    estimatedDate.setDate(estimatedDate.getDate() + weeksNeeded * 7);
  }

  let requiredWeekly = 0;
  if (targetDate) {
    const parsedTarget = new Date(`${targetDate}T12:00:00`);
    if (!Number.isNaN(parsedTarget.getTime())) {
      const millisecondsToTarget = parsedTarget.getTime() - Date.now();
      const weeksToTarget = millisecondsToTarget / (7 * 24 * 60 * 60 * 1000);
      requiredWeekly = weeksToTarget > 0 ? remaining / weeksToTarget : null;
    }
  }

  return {
    remaining,
    weeksNeeded,
    estimatedDate,
    requiredWeekly,
  };
}

export function monthKey(date) {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
}

export function getMonthSummary(transactions = [], month) {
  const safeTransactions = Array.isArray(transactions) ? transactions : [];
  const currentMonth = month || monthKey(new Date());
  const selected = safeTransactions.filter((item) => item.timestamp?.slice(0, 7) === currentMonth);

  const deposits = selected.filter((item) => item.type === "deposit");
  const withdrawals = selected.filter((item) => item.type === "withdraw");
  const depositTotal = deposits.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const withdrawalTotal = withdrawals.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const biggestDeposit = deposits.reduce(
    (largest, item) => Math.max(largest, Number(item.amount) || 0),
    0,
  );

  const weekTotals = new Map();
  for (const deposit of deposits) {
    const date = new Date(deposit.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    const week = Math.ceil(date.getDate() / 7);
    weekTotals.set(week, (weekTotals.get(week) || 0) + (Number(deposit.amount) || 0));
  }
  const busiest = [...weekTotals.entries()].sort((a, b) => b[1] - a[1])[0];

  const currentDate = new Date(`${currentMonth}-01T12:00:00`);
  const previousDate = new Date(currentDate);
  previousDate.setMonth(previousDate.getMonth() - 1);
  const previousMonth = monthKey(previousDate);
  const previousMonthDeposits = safeTransactions
    .filter((item) => item.type === "deposit" && item.timestamp?.slice(0, 7) === previousMonth)
    .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return {
    deposits: depositTotal,
    depositCount: deposits.length,
    withdrawals: withdrawalTotal,
    net: depositTotal - withdrawalTotal,
    biggestDeposit,
    busiestWeek: busiest ? `Week ${busiest[0]}` : null,
    previousMonthDeposits,
  };
}

export function getWrappedActivityBuckets(transactions = [], mode = "month", period) {
  const isYear = mode === "year";
  const count = isYear ? 12 : 5;
  const values = Array(count).fill(0);
  const labels = isYear
    ? Array.from({ length: 12 }, (_, index) => new Date(2000, index, 1).toLocaleDateString("en-IN", { month: "short" }))
    : ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"];
  for (const transaction of Array.isArray(transactions) ? transactions : []) {
    if (!["deposit", "withdraw"].includes(transaction.type) || !transaction.timestamp) continue;
    if (isYear ? transaction.timestamp.slice(0, 4) !== period : transaction.timestamp.slice(0, 7) !== period) continue;
    const date = new Date(transaction.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    const index = isYear ? date.getMonth() : Math.min(4, Math.floor((date.getDate() - 1) / 7));
    values[index] += Number(transaction.amount) || 0;
  }
  return { labels, values };
}

export function getYearSummary(transactions = [], year) {
  const safeTransactions = Array.isArray(transactions) ? transactions : [];
  const selected = safeTransactions.filter((item) => item.timestamp?.slice(0, 4) === year);
  const deposits = selected.filter((item) => item.type === "deposit");
  const withdrawals = selected.filter((item) => item.type === "withdraw");
  const activity = getWrappedActivityBuckets(selected, "year", year);
  const busiestIndex = activity.values.indexOf(Math.max(...activity.values));
  const total = (items) => items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return {
    deposits: total(deposits),
    depositCount: deposits.length,
    withdrawals: total(withdrawals),
    net: total(deposits) - total(withdrawals),
    biggestDeposit: deposits.reduce((largest, item) => Math.max(largest, Number(item.amount) || 0), 0),
    busiestWeek: activity.values.some((value) => value > 0) ? activity.labels[busiestIndex] : null,
    previousMonthDeposits: 0,
  };
}

export function getWrappedInsights(state, mode = "month", period) {
  const transactions = (Array.isArray(state?.transactions) ? state.transactions : [])
    .filter((transaction) => {
      if (!transaction.timestamp) return false;
      return mode === "year"
        ? transaction.timestamp.slice(0, 4) === period
        : transaction.timestamp.slice(0, 7) === period;
    });
  const deposits = transactions.filter((transaction) => transaction.type === "deposit");
  const byGoal = new Map();
  for (const transaction of deposits) {
    const goal = state.goals.find((item) => item.id === transaction.goalId);
    if (!goal) continue;
    const current = byGoal.get(goal.id) || { goalId: goal.id, name: goal.name, amount: 0 };
    current.amount += Number(transaction.amount) || 0;
    byGoal.set(goal.id, current);
  }
  const mostContributedGoal = [...byGoal.values()].sort((first, second) => second.amount - first.amount)[0] || null;
  const activeProfileId = state.profile?.id;
  const activeProfileName = state.profile?.name;
  const contributedGoalIds = new Set(deposits
    .filter((transaction) => activeProfileId && transaction.userId
      ? transaction.userId === activeProfileId
      : transaction.user === activeProfileName)
    .map((transaction) => transaction.goalId));
  const buddyTotals = new Map();
  for (const transaction of deposits) {
    if (!contributedGoalIds.has(transaction.goalId)) continue;
    const isCurrentUser = activeProfileId && transaction.userId
      ? transaction.userId === activeProfileId
      : transaction.user === activeProfileName;
    if (isCurrentUser) continue;
    const name = transaction.user || "Demo member";
    const current = buddyTotals.get(name) || 0;
    buddyTotals.set(name, current + (Number(transaction.amount) || 0));
  }
  const moneyBuddyEntry = [...buddyTotals.entries()].sort((first, second) => second[1] - first[1])[0];
  const contributorsByGoal = new Map();
  for (const transaction of deposits) {
    if (!transaction.goalId) continue;
    const contributor = transaction.userId || transaction.user;
    if (!contributor) continue;
    const contributors = contributorsByGoal.get(transaction.goalId) || new Set();
    contributors.add(contributor);
    contributorsByGoal.set(transaction.goalId, contributors);
  }
  const hasGroupActivity = [...contributorsByGoal.values()].some((contributors) => contributors.size > 1);
  const totalSaved = transactions.reduce((sum, transaction) => (
    sum + (transaction.type === "deposit" ? 1 : transaction.type === "withdraw" ? -1 : 0) * (Number(transaction.amount) || 0)
  ), 0);
  return {
    mostContributedGoal,
    goalsCompleted: (state.goals || []).filter((goal) => Number(goal.goal) > 0 && goalProgress(goal) >= 100).length,
    totalSaved,
    moneyBuddy: moneyBuddyEntry ? { name: moneyBuddyEntry[0], amount: moneyBuddyEntry[1] } : null,
    hasGroupActivity,
    hasActivity: transactions.some((transaction) => ["deposit", "withdraw"].includes(transaction.type)),
  };
}

function hasSevenDayDepositStreak(transactions) {
  const uniqueDays = new Set(
    transactions
      .filter((item) => item.type === "deposit" && item.timestamp)
      .map((item) => new Date(item.timestamp).toDateString())
      .filter((value) => value !== "Invalid Date"),
  );
  if (uniqueDays.size < 7) return false;

  const dates = [...uniqueDays].map((value) => new Date(value)).sort((a, b) => b - a);
  let longest = 1;
  let current = 1;
  for (let index = 1; index < dates.length; index += 1) {
    const difference = Math.round((dates[index - 1] - dates[index]) / (24 * 60 * 60 * 1000));
    if (difference === 1) {
      current += 1;
      longest = Math.max(longest, current);
    } else if (difference > 1) {
      current = 1;
    }
  }
  return longest >= 7;
}

export function getAchievements(state) {
  const goals = Array.isArray(state?.goals) ? state.goals : [];
  const transactions = Array.isArray(state?.transactions) ? state.transactions : [];
  const deposits = transactions.filter((item) => item.type === "deposit");
  const totalSaved = goals.reduce((sum, goal) => sum + (Number(goal.savedAmount) || 0), 0);

  return [
    { id: "first-deposit", title: "First Deposit", description: "Make the first contribution to a savings goal.", icon: "🪙", unlocked: deposits.length >= 1 },
    { id: "first-500", title: "First ₹500 Saved", description: "Save at least ₹500 across your goals.", icon: "🌱", unlocked: totalSaved >= 500 },
    { id: "quarter", title: "25% Milestone", description: "Reach 25% of any savings goal.", icon: "¼", unlocked: goals.some((goal) => goalProgress(goal) >= 25) },
    { id: "halfway", title: "Halfway There", description: "Reach 50% of any savings goal.", icon: "½", unlocked: goals.some((goal) => goalProgress(goal) >= 50) },
    { id: "three-quarter", title: "75% Milestone", description: "Reach 75% of any savings goal.", icon: "¾", unlocked: goals.some((goal) => goalProgress(goal) >= 75) },
    { id: "goal-complete", title: "Goal Completed", description: "Fill a savings goal completely.", icon: "🏆", unlocked: goals.some((goal) => goalProgress(goal) >= 100) },
    { id: "seven-day-streak", title: "7-Day Streak", description: "Contribute on seven distinct consecutive days.", icon: "🔥", unlocked: hasSevenDayDepositStreak(transactions) },
    { id: "group-achieved", title: "Group Goal Achieved", description: "Complete a Family, Friends, or Community / Cause goal.", icon: "🤝", unlocked: goals.some((goal) => ["Family", "Friends", "Community / Cause"].includes(goal.type) && goalProgress(goal) >= 100) },
  ];
}

export function getGoalFactSheet(state, goal) {
  if (!goal) {
    return {
      goalName: null,
      goalType: null,
      currentSaved: 0,
      target: 0,
      remaining: 0,
      percentComplete: 0,
      recentDeposits: [],
      recentWithdrawals: [],
      biggestContribution: 0,
      members: [],
    };
  }

  const transactions = Array.isArray(state?.transactions) ? state.transactions : [];
  const goalTransactions = transactions
    .filter((item) => item.goalId === goal.id)
    .slice()
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  const deposits = goalTransactions.filter((item) => item.type === "deposit");
  const withdrawals = goalTransactions.filter((item) => item.type === "withdraw");
  const currentSaved = Math.max(0, Number(goal.savedAmount) || 0);
  const target = Math.max(0, Number(goal.goal) || 0);

  return {
    goalName: goal.name,
    goalType: goal.type,
    currentSaved,
    target,
    remaining: Math.max(0, target - currentSaved),
    percentComplete: goalProgress(goal),
    recentDeposits: deposits.slice(0, 5).map((item) => ({
      amount: Number(item.amount) || 0,
      user: item.user || "Demo user",
      timestamp: item.timestamp,
      description: item.description || "Goal contribution",
    })),
    recentWithdrawals: withdrawals.slice(0, 5).map((item) => ({
      amount: Number(item.amount) || 0,
      user: item.user || "Demo user",
      timestamp: item.timestamp,
      description: item.description || "Goal withdrawal",
    })),
    biggestContribution: deposits.reduce((largest, item) => Math.max(largest, Number(item.amount) || 0), 0),
    members: Array.isArray(goal.members) ? goal.members : [],
  };
}
