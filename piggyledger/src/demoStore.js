import { DEMO_TRANSACTION_CAP } from "./finance";

export const DEMO_STORE_KEY = "piggyledger-demo-v2";

const recentTransactions = new Map();
const FRIEND_GROUPS = [
  { id: "college-squad", name: "College Squad", members: ["Alex", "Maya", "Arjun"] },
  { id: "weekend-crew", name: "Weekend Crew", members: ["Alex", "Sam", "Nia"] },
];
const FAMILY_ROSTER = [
  { id: "family-alex", name: "Alex", role: "parent", demoId: "DEMO-PARENT-01", status: "accepted" },
  { id: "family-maya", name: "Maya", role: "child", demoId: "DEMO-CHILD-02", status: "accepted" },
  { id: "family-arjun", name: "Arjun", role: "child", demoId: "DEMO-CHILD-03", status: "accepted" },
];

const isoDaysAgo = (days) => {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - days);
  return date.toISOString();
};

export function makeId(prefix = "demo") {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getDemoUserId(name) {
  const slug = String(name || "demo-user").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `demo-user-${slug || "unknown"}`;
}

export function makeTransaction({
  state = null,
  type,
  amount,
  description = "",
  user = "Demo user",
  userId = null,
  goalId = null,
  timestamp = new Date().toISOString(),
  reason = "",
  reviewFlag = null,
  idempotencyKey = null,
  enforceIdempotency = true,
}) {
  const numericAmount = Number(amount);
  if (!["fund", "deposit", "withdraw"].includes(type)) {
    throw new Error("Unsupported simulated transaction type.");
  }
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Transaction amount must be greater than zero.");
  }

  const cleanDescription = String(description).trim();
  const cleanUser = String(user).trim() || "Demo user";
  const signature = idempotencyKey || [type, numericAmount, goalId || "", cleanUser, cleanDescription].join("|");
  const now = Date.now();
  for (const [key, createdAt] of recentTransactions) {
    if (now - createdAt >= 2000) recentTransactions.delete(key);
  }
  const sameRecentTransaction = state?.transactions?.some((transaction) => {
    const transactionTime = new Date(transaction.timestamp).getTime();
    return transaction.type === type &&
      Number(transaction.amount) === numericAmount &&
      (transaction.goalId || null) === goalId &&
      (transaction.user || "Demo user") === cleanUser &&
      (transaction.description || "") === cleanDescription &&
      now - transactionTime >= 0 &&
      now - transactionTime < 2000;
  });
  if (enforceIdempotency && (recentTransactions.has(signature) || sameRecentTransaction)) {
    throw new Error("That identical simulated transaction was just submitted. Please wait a moment.");
  }
  if (enforceIdempotency) recentTransactions.set(signature, now);

  return {
    id: makeId(type),
    type,
    amount: numericAmount,
    description: cleanDescription,
    user: cleanUser,
    userId,
    goalId,
    timestamp,
    demo: true,
    ...(String(reason).trim() ? { reason: String(reason).trim() } : {}),
    ...(reviewFlag ? { reviewFlag } : {}),
  };
}

export function appendTransaction(state, transaction) {
  if (!transaction?.id || !Array.isArray(state?.transactions)) {
    throw new Error("Cannot append an invalid simulated transaction.");
  }
  if (state.transactions.some((existing) => existing.id === transaction.id)) {
    throw new Error("This simulated transaction has already been recorded.");
  }
  return [...state.transactions, transaction];
}

export function createDefaultState() {
  const goalId = "sample-pondicherry-trip";
  const openingBalance = 1000;
  return {
    hasStarted: false,
    profile: { id: getDemoUserId("Alex"), name: "Alex", role: "parent", soundEnabled: false },
    walletBalance: openingBalance,
    totalFunded: openingBalance,
    goals: [{
      id: goalId,
      name: "Weekend in Pondicherry",
      goal: 12000,
      savedAmount: 2500,
      date: (() => {
        const date = new Date();
        date.setDate(date.getDate() + 75);
        return date.toISOString().slice(0, 10);
      })(),
      type: "Friends",
      members: ["Alex", "Maya", "Arjun"],
      memberRecords: ["Alex", "Maya", "Arjun"].map((name) => ({ id: `sample-${name.toLowerCase()}`, name, status: "accepted" })),
      createdAt: isoDaysAgo(30),
    }],
    transactions: [
      makeTransaction({ type: "fund", amount: openingBalance, description: "Opening simulated wallet", user: "Alex", timestamp: isoDaysAgo(30), enforceIdempotency: false }),
      makeTransaction({ type: "deposit", amount: 1200, description: "Trip contribution", user: "Maya", goalId, timestamp: isoDaysAgo(18), enforceIdempotency: false }),
      makeTransaction({ type: "deposit", amount: 800, description: "Sharing the travel fund", user: "Arjun", goalId, timestamp: isoDaysAgo(11), enforceIdempotency: false }),
      makeTransaction({ type: "deposit", amount: 500, description: "Added my part", user: "Alex", goalId, timestamp: isoDaysAgo(4), enforceIdempotency: false }),
    ],
    letters: [],
    chats: {},
    pendingApprovals: [],
    inviteCodes: [],
    seenWrappedKeys: [],
    friendGroups: FRIEND_GROUPS,
    familyRoster: FAMILY_ROSTER,
  };
}

function isValidDemoState(value) {
  return Boolean(
    value &&
    typeof value === "object" &&
    Array.isArray(value.goals) &&
    Array.isArray(value.transactions) &&
    Number.isFinite(Number(value.walletBalance)),
  );
}

export function readDemoState() {
  if (typeof window === "undefined" || !window.localStorage) {
    return { data: createDefaultState(), error: null };
  }
  try {
    const raw = window.localStorage.getItem(DEMO_STORE_KEY);
    if (!raw) {
      const data = createDefaultState();
      writeDemoState(data);
      return { data, error: null };
    }
    const parsed = JSON.parse(raw);
    if (!isValidDemoState(parsed)) throw new Error("Saved demo data is incomplete.");
    const defaults = createDefaultState();
    const data = {
      ...defaults,
      ...parsed,
      walletBalance: Math.max(0, Number(parsed.walletBalance)),
      profile: {
        ...defaults.profile,
        ...(parsed.profile || {}),
        id: getDemoUserId(parsed.profile?.name || defaults.profile.name),
      },
      goals: parsed.goals.map((goal) => ({
        ...goal,
        goal: Math.max(0, Number(goal.goal) || 0),
        savedAmount: Math.max(0, Number(goal.savedAmount) || 0),
        members: Array.isArray(goal.members) ? goal.members : [],
        memberRecords: Array.isArray(goal.memberRecords) ? goal.memberRecords : [],
        closed: Boolean(goal.closed),
        ...(goal.community && typeof goal.community === "object"
          ? {
            community: {
              ...goal.community,
              admins: Array.isArray(goal.community.admins) ? goal.community.admins : [],
              verificationDocuments: Array.isArray(goal.community.verificationDocuments) ? goal.community.verificationDocuments : [],
            },
          }
          : {}),
      })),
      transactions: parsed.transactions
        .filter((transaction) => transaction && typeof transaction === "object" &&
          ["fund", "deposit", "withdraw"].includes(transaction.type) &&
          Number.isFinite(Number(transaction.amount)) && Number(transaction.amount) > 0)
        .map((transaction) => ({
          ...transaction,
          demo: true,
          amount: Number(transaction.amount),
          ...(transaction.user ? { userId: getDemoUserId(transaction.user) } : {}),
        })),
      letters: Array.isArray(parsed.letters) ? parsed.letters : [],
      chats: parsed.chats && typeof parsed.chats === "object" ? parsed.chats : {},
      pendingApprovals: Array.isArray(parsed.pendingApprovals) ? parsed.pendingApprovals : [],
      inviteCodes: (Array.isArray(parsed.inviteCodes) ? parsed.inviteCodes : []).map((invite) => (
        invite.status === "active" && new Date(invite.expiresAt).getTime() <= Date.now()
          ? { ...invite, status: "expired" }
          : invite
      )),
      seenWrappedKeys: Array.isArray(parsed.seenWrappedKeys) ? parsed.seenWrappedKeys.filter((key) => typeof key === "string") : [],
      friendGroups: Array.isArray(parsed.friendGroups) ? parsed.friendGroups : FRIEND_GROUPS,
      familyRoster: Array.isArray(parsed.familyRoster) ? parsed.familyRoster : FAMILY_ROSTER,
    };
    return { data, error: null };
  } catch (error) {
    const data = createDefaultState();
    writeDemoState(data);
    return { data, error: `We repaired corrupted demo data and restored the sample experience. ${error.message}` };
  }
}

export function writeDemoState(state) {
  if (typeof window === "undefined" || !window.localStorage) return false;
  try {
    window.localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error("PiggyLedger could not save demo data.", error);
    return false;
  }
}

export function resetDemoState() {
  const data = createDefaultState();
  writeDemoState(data);
  recentTransactions.clear();
  return data;
}

export function validateDemoTransaction(state, { type, amount, goalId = null, reason = "" }) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return { valid: false, error: "Enter an amount greater than zero." };
  }
  if (type === "withdraw" && !String(reason).trim()) {
    return { valid: false, error: "A reason note is required for every simulated withdrawal." };
  }
  if (numericAmount > DEMO_TRANSACTION_CAP && !String(reason).trim()) {
    return { valid: false, error: `Transactions above ${DEMO_TRANSACTION_CAP.toLocaleString("en-IN")} require a reason note · Simulated Demo.` };
  }
  if (type === "fund") return { valid: true, error: null };
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal) return { valid: false, error: "Choose a valid savings goal." };
  if (goal.closed) return { valid: false, error: "This goal is closed and cannot accept transactions." };
  if (type === "deposit") {
    if (numericAmount > Math.max(0, goal.goal - goal.savedAmount)) {
      return { valid: false, error: "This would exceed the remaining goal amount." };
    }
    if (goal.type === "Solo" && numericAmount > Number(state.walletBalance)) {
      return { valid: false, error: "This exceeds your simulated wallet balance." };
    }
    return { valid: true, error: null };
  }
  if (type === "withdraw") {
    if (numericAmount > Number(goal.savedAmount)) {
      return { valid: false, error: "This exceeds the amount saved in this goal." };
    }
    return { valid: true, error: null };
  }
  return { valid: false, error: "Unsupported simulated transaction type." };
}

function randomCodePart(length = 4) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = new Uint32Array(length);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(values);
  else for (let index = 0; index < length; index += 1) values[index] = Math.floor(Math.random() * 0xffffffff);
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

export function createGoalInviteCode({ goalId, goalType, role, createdBy, now = new Date() }) {
  if (!goalId || !["Family", "Friends", "Community / Cause"].includes(goalType)) {
    throw new Error("Invite codes must belong to a group goal.");
  }
  if (!["child", "member", "trustee"].includes(role)) throw new Error("Choose a supported invite role.");
  if ((goalType === "Family" && role !== "child") || (goalType === "Friends" && role !== "member") || (goalType === "Community / Cause" && role !== "trustee")) {
    throw new Error("The invite role does not match this goal type.");
  }
  const prefix = goalType === "Family" ? "FAM" : goalType === "Friends" ? "FRI" : "CAUSE";
  return {
    id: makeId("invite"),
    code: `PIG-${prefix}-${randomCodePart()}-${randomCodePart()}`,
    goalId,
    goalType,
    role,
    createdBy: String(createdBy || "Demo Parent"),
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
    status: "active",
  };
}

export function redeemGoalInvite(state, rawCode, memberName, now = new Date()) {
  const codeText = String(rawCode || "").trim().toUpperCase();
  const codeIndex = (state.inviteCodes || []).findIndex((invite) => invite.code === codeText);
  if (codeIndex < 0) return { state, error: "That Goal Invite Code was not found in this browser." };
  const invite = state.inviteCodes[codeIndex];
  if (invite.status !== "active") {
    return { state, error: `This Goal Invite Code is already ${invite.status}. Codes can be used once.` };
  }
  if (new Date(invite.expiresAt).getTime() <= now.getTime()) {
    const inviteCodes = state.inviteCodes.map((item, index) => index === codeIndex ? { ...item, status: "expired" } : item);
    return { state: { ...state, inviteCodes }, error: "This Goal Invite Code has expired." };
  }
  const goal = state.goals.find((item) => item.id === invite.goalId && !item.closed);
  if (!goal || goal.type !== invite.goalType) return { state, error: "This code no longer matches an available goal." };
  const records = goal.memberRecords || [];
  if (goal.type === "Friends" && goal.members.length + records.filter((member) => member.status === "pending").length >= 6) {
    return { state, error: "This Friends goal already has the maximum of 6 active or pending members." };
  }
  if (goal.type === "Community / Cause" &&
    (goal.community?.admins?.length || 0) + records.filter((member) => member.role === "trustee" && member.status === "pending").length >= 3) {
    return { state, error: "This Community / Cause already has the maximum of three active or pending designated admins." };
  }
  const cleanName = String(memberName || "").trim();
  if (!cleanName) return { state, error: "Enter a demo member name to redeem this code." };
  const invitedMember = records.find((member) =>
    member.name.toLowerCase() === cleanName.toLowerCase() && member.status === "invited");
  if (goal.members.some((name) => name.toLowerCase() === cleanName.toLowerCase()) ||
    records.some((member) => member.name.toLowerCase() === cleanName.toLowerCase() && member.status === "pending")) {
    return { state, error: "That demo member is already listed or has a pending join request." };
  }
  if (invitedMember && invitedMember.role !== invite.role) {
    return { state, error: "The invited demo profile does not match this Goal Invite Code role." };
  }
  const member = invitedMember
    ? { ...invitedMember, status: "pending" }
    : {
      id: makeId("member"),
      name: cleanName,
      role: invite.role,
      status: "pending",
      demoId: `DEMO-${invite.role.toUpperCase()}-${randomCodePart(6)}`,
    };
  const approval = {
    id: makeId("approval"),
    type: "member_join",
    goalId: goal.id,
    goalName: goal.name,
    requestedBy: cleanName,
    member,
    status: "pending",
    createdAt: now.toISOString(),
  };
  return {
    state: {
      ...state,
      inviteCodes: state.inviteCodes.map((item, index) => index === codeIndex
        ? { ...item, status: "used", usedAt: now.toISOString(), usedBy: cleanName }
        : item),
      goals: state.goals.map((item) => item.id === goal.id
        ? {
          ...item,
          memberRecords: invitedMember
            ? item.memberRecords.map((record) => record.id === invitedMember.id ? member : record)
            : [...(item.memberRecords || []), member],
        }
        : item),
      familyRoster: invite.role === "child"
        ? invitedMember
          ? state.familyRoster.map((record) => record.id === invitedMember.id ? member : record)
          : [...state.familyRoster, member]
        : state.familyRoster,
      pendingApprovals: [approval, ...(state.pendingApprovals || [])],
    },
    error: null,
    approval,
  };
}

export function revokeGoalInvite(state, inviteId) {
  let revoked = false;
  const inviteCodes = state.inviteCodes.map((invite) => {
    if (invite.id !== inviteId || invite.status !== "active") return invite;
    revoked = true;
    return { ...invite, status: "revoked" };
  });
  return {
    state: { ...state, inviteCodes },
    error: revoked ? null : "Only an active, unused Goal Invite Code can be revoked.",
  };
}
