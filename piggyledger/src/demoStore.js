import {
  DEMO_TRANSACTION_CAP,
  getDemoUserId,
  getEligibleApprovalVoters,
  getRequiredApprovals,
  isCommunityAdmin,
  isValidGoalDate,
} from "./finance";

export { getDemoUserId } from "./finance";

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

export function createWithdrawalRequest(state, {
  goalId,
  amount,
  reason,
  requestedBy,
  requestedById,
  requestedRole,
  closeGoal = false,
}) {
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal) return { state, request: null, error: "That savings goal is no longer available." };

  const voterOptions = { requesterId: requestedById, requesterRole: requestedRole, familyRoster: state.familyRoster || [] };
  const eligibleVoters = getEligibleApprovalVoters(goal, voterOptions);
  const requiredApprovals = getRequiredApprovals(goal, requestedById, requestedRole);
  if (eligibleVoters.length < requiredApprovals) {
    return {
      state,
      request: null,
      error: goal.type === "Community / Cause"
        ? "Two designated admins who are not the requester are needed. A non-admin can submit this request, or add a third admin."
        : "At least one other eligible group member is needed to review this request.",
    };
  }

  const request = {
    id: makeId("approval"),
    type: goal.type === "Family" ? "family_withdrawal" : goal.type === "Friends" ? "friends_withdrawal" : "community_disbursement",
    goalId: goal.id,
    goalName: goal.name,
    amount: Number(amount),
    reason: String(reason || "").trim(),
    requestedBy,
    requestedById,
    requestedRole,
    closeGoal,
    status: "pending",
    approvals: [],
    rejections: [],
    eligibleVoters,
    eligibleVoterIds: eligibleVoters.map((voter) => voter.id),
    requiredApprovals,
    createdAt: new Date().toISOString(),
  };
  return {
    state: { ...state, pendingApprovals: [...(state.pendingApprovals || []), request] },
    request,
    error: null,
  };
}

export function recordApprovalVote(state, approvalId, voterId, approved) {
  const request = (state.pendingApprovals || []).find((item) => item.id === approvalId);
  if (!request || request.status !== "pending" || request.type === "member_join") {
    return { state, request: null, error: "This simulated approval request is no longer pending." };
  }
  if (!(request.eligibleVoterIds || []).includes(voterId)) {
    return { state, request, error: "This demo profile is not an eligible voter for the request." };
  }
  const goal = state.goals.find((item) => item.id === request.goalId);
  if (request.type === "community_disbursement" && !isCommunityAdmin(goal, { id: voterId })) {
    return { state, request, error: "Admin-only control: only a currently designated admin can vote on this disbursement." };
  }
  if ([...(request.approvals || []), ...(request.rejections || [])].includes(voterId)) {
    return { state, request, error: "This demo profile has already voted on this request." };
  }

  const approvals = approved ? [...(request.approvals || []), voterId] : [...(request.approvals || [])];
  const rejections = approved ? [...(request.rejections || [])] : [...(request.rejections || []), voterId];
  const required = Number(request.requiredApprovals) || 1;
  const remaining = request.eligibleVoterIds.length - approvals.length - rejections.length;
  const status = approvals.length >= required
    ? "ready"
    : approvals.length + remaining < required
      ? "declined"
      : "pending";
  const updatedRequest = { ...request, approvals, rejections, status };
  return {
    state: {
      ...state,
      pendingApprovals: state.pendingApprovals.map((item) => item.id === approvalId ? updatedRequest : item),
    },
    request: updatedRequest,
    error: null,
  };
}

export function updateCommunityPolicy(state, goalId, policy, actorId) {
  const allowedPolicies = ["Refund to wallet", "Extend deadline", "Transfer to backup cause"];
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal || goal.type !== "Community / Cause") return { state, error: "That Community / Cause goal is unavailable." };
  if (!isCommunityAdmin(goal, { id: actorId })) return { state, error: "Only a designated admin can edit this Community / Cause policy." };
  if (!allowedPolicies.includes(policy)) return { state, error: "Choose a valid simulated surplus policy." };
  return {
    state: {
      ...state,
      goals: state.goals.map((item) => item.id === goalId
        ? { ...item, community: { ...item.community, surplusPolicy: policy } }
        : item),
    },
    error: null,
  };
}

export function updateGoalDeadline(state, goalId, date, actor) {
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal) return { state, error: "That savings goal is no longer available." };
  if (!isValidGoalDate(date)) return { state, error: "Choose today or a future date for this simulated goal." };
  if (goal.type === "Community / Cause" && !isCommunityAdmin(goal, actor)) {
    return { state, error: "Admin-only control: only a designated admin can edit this Community / Cause deadline." };
  }
  return {
    state: { ...state, goals: state.goals.map((item) => item.id === goalId ? { ...item, date } : item) },
    error: null,
  };
}

export function updateCommunityVerificationDocument(state, goalId, documentId, changes, actor) {
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal || goal.type !== "Community / Cause") return { state, error: "That Community / Cause goal is unavailable." };
  if (!isCommunityAdmin(goal, actor)) return { state, error: "Admin-only control: only a designated admin can update verification metadata." };
  return {
    state: {
      ...state,
      goals: state.goals.map((item) => item.id === goalId
        ? {
          ...item,
          community: {
            ...item.community,
            verificationDocuments: (item.community.verificationDocuments || []).map((document) =>
              document.id === documentId ? { ...document, ...changes } : document),
          },
        }
        : item),
    },
    error: null,
  };
}

export function markCommunityGoalVerified(state, goalId, actor) {
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal || goal.type !== "Community / Cause") return { state, error: "That Community / Cause goal is unavailable." };
  if (!isCommunityAdmin(goal, actor)) return { state, error: "Admin-only control: only a designated admin can update this demo verification status." };
  if (goal.community?.verificationDocuments?.length !== 3 ||
    !goal.community.verificationDocuments.every((document) => document.checked && document.filename)) {
    return { state, error: "Complete all three filename checkboxes before marking this goal Simulated Verified." };
  }
  return {
    state: {
      ...state,
      goals: state.goals.map((item) => item.id === goalId
        ? { ...item, community: { ...item.community, verificationStatus: "Simulated Verified" } }
        : item),
    },
    error: null,
  };
}

export function removeCommunityMember(state, goalId, memberId, actorId) {
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal || goal.type !== "Community / Cause") return { state, error: "That Community / Cause goal is unavailable." };
  if (!isCommunityAdmin(goal, { id: actorId })) return { state, error: "Only a designated admin can remove Community / Cause members." };
  const member = (goal.memberRecords || []).find((item) => item.id === memberId);
  if (!member) return { state, error: "That member is no longer part of this goal." };
  if (isCommunityAdmin(goal, { id: getDemoUserId(member.name), name: member.name })) {
    return { state, error: "Designated admins cannot be removed through the member roster." };
  }
  return {
    state: {
      ...state,
      goals: state.goals.map((item) => item.id === goalId
        ? {
          ...item,
          members: item.members.filter((name) => name !== member.name),
          memberRecords: item.memberRecords.filter((record) => record.id !== memberId),
        }
        : item),
    },
    error: null,
  };
}

export function resolveCommunityMemberRequest(state, approvalId, actor, approved) {
  const approval = (state.pendingApprovals || []).find((item) => item.id === approvalId && item.type === "member_join" && item.status === "pending");
  const goal = state.goals.find((item) => item.id === approval?.goalId);
  if (!approval || goal?.type !== "Community / Cause") {
    return { state, error: "That Community / Cause join request is no longer pending." };
  }
  if (!isCommunityAdmin(goal, actor)) {
    return { state, error: "Admin-only control: only a designated admin can review this join request." };
  }
  if (approved && approval.member?.role === "trustee" && (goal.community?.admins || []).length >= 3) {
    return { state, error: "This Community / Cause already has the maximum of three designated admins." };
  }
  return {
    state: {
      ...state,
      pendingApprovals: state.pendingApprovals.map((item) => item.id === approvalId
        ? { ...item, status: approved ? "accepted" : "declined", resolvedAt: new Date().toISOString() }
        : item),
      goals: state.goals.map((item) => item.id === goal.id
        ? {
          ...item,
          memberRecords: (item.memberRecords || []).map((member) =>
            member.id === approval.member.id ? { ...member, status: approved ? "accepted" : "declined" } : member),
          members: approved && !item.members.includes(approval.member.name) ? [...item.members, approval.member.name] : item.members,
          ...(approved && approval.member.role === "trustee"
            ? {
              community: {
                ...item.community,
                admins: [...new Set([...(item.community.admins || []), approval.member.name])],
                adminIds: [...new Set([...(item.community.adminIds || []), getDemoUserId(approval.member.name)])],
              },
            }
            : {}),
        }
        : item),
    },
    error: null,
  };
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
    const familyRoster = Array.isArray(parsed.familyRoster) ? parsed.familyRoster : FAMILY_ROSTER;
    const goals = parsed.goals.map((goal) => {
      const community = goal.community && typeof goal.community === "object" ? goal.community : null;
      const admins = community
        ? [...new Set([community.organizer, ...(Array.isArray(community.admins) ? community.admins : [])].filter(Boolean))].slice(0, 3)
        : [];
      return {
        ...goal,
        goal: Math.max(0, Number(goal.goal) || 0),
        savedAmount: Math.max(0, Number(goal.savedAmount) || 0),
        members: Array.isArray(goal.members) ? goal.members : [],
        memberRecords: Array.isArray(goal.memberRecords) ? goal.memberRecords : [],
        closed: Boolean(goal.closed),
        ...(community
          ? {
            community: {
              ...community,
              admins,
              adminIds: admins.map(getDemoUserId),
              verificationDocuments: Array.isArray(community.verificationDocuments) ? community.verificationDocuments : [],
            },
          }
          : {}),
      };
    });
    const pendingApprovals = (Array.isArray(parsed.pendingApprovals) ? parsed.pendingApprovals : []).map((approval) => {
      if (!["family_withdrawal", "friends_withdrawal", "community_disbursement"].includes(approval.type)) return approval;
      const goal = goals.find((item) => item.id === approval.goalId);
      if (!goal) return { ...approval, approvals: [], rejections: [] };
      const requesterId = approval.requestedById || getDemoUserId(approval.requestedBy);
      const voters = getEligibleApprovalVoters(goal, {
        requesterId,
        requesterRole: approval.requestedRole,
        familyRoster,
      });
      const voteIds = (votes) => [...new Set((Array.isArray(votes) ? votes : []).map((vote) =>
        typeof vote === "string" ? vote : vote?.userId || getDemoUserId(vote?.name)))];
      return {
        ...approval,
        requestedById: requesterId,
        approvals: voteIds(approval.approvals),
        rejections: voteIds(approval.rejections),
        eligibleVoters: voters,
        eligibleVoterIds: voters.map((voter) => voter.id),
        requiredApprovals: Number(approval.requiredApprovals) || getRequiredApprovals(goal, requesterId, approval.requestedRole),
      };
    });
    const data = {
      ...defaults,
      ...parsed,
      walletBalance: Math.max(0, Number(parsed.walletBalance)),
      profile: {
        ...defaults.profile,
        ...(parsed.profile || {}),
        id: getDemoUserId(parsed.profile?.name || defaults.profile.name),
      },
      goals,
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
      pendingApprovals,
      inviteCodes: (Array.isArray(parsed.inviteCodes) ? parsed.inviteCodes : []).map((invite) => (
        invite.status === "active" && new Date(invite.expiresAt).getTime() <= Date.now()
          ? { ...invite, status: "expired" }
          : invite
      )),
      seenWrappedKeys: Array.isArray(parsed.seenWrappedKeys) ? parsed.seenWrappedKeys.filter((key) => typeof key === "string") : [],
      friendGroups: Array.isArray(parsed.friendGroups) ? parsed.friendGroups : FRIEND_GROUPS,
      familyRoster,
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
  if ((goalType === "Family" && role !== "child") ||
    (goalType === "Friends" && role !== "member") ||
    (goalType === "Community / Cause" && !["member", "trustee"].includes(role))) {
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
  if (goal.type === "Community / Cause" && invite.role === "trustee" &&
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

export function createCommunityGoalInvite(state, goalId, actor, role = "member") {
  const goal = state.goals.find((item) => item.id === goalId);
  if (!goal || goal.type !== "Community / Cause") return { state, invite: null, error: "That Community / Cause goal is unavailable." };
  if (!isCommunityAdmin(goal, actor)) return { state, invite: null, error: "Admin-only control: only a designated admin can issue this code." };
  if (!["member", "trustee"].includes(role)) return { state, invite: null, error: "Choose a valid Community / Cause invite role." };
  const pendingTrustees = (goal.memberRecords || []).filter((member) => member.role === "trustee" && member.status === "pending").length;
  if (role === "trustee" && (goal.community?.admins || []).length + pendingTrustees >= 3) {
    return { state, invite: null, error: "This Community / Cause already has the maximum of three designated admins." };
  }
  const invite = createGoalInviteCode({
    goalId,
    goalType: goal.type,
    role,
    createdBy: actor.name,
  });
  return {
    state: { ...state, inviteCodes: [...(state.inviteCodes || []), invite] },
    invite,
    error: null,
  };
}

export function revokeGoalInviteAs(state, inviteId, actor) {
  const invite = (state.inviteCodes || []).find((item) => item.id === inviteId);
  const goal = state.goals.find((item) => item.id === invite?.goalId);
  if (!goal) return { state, error: "That Goal Invite Code is no longer attached to a goal." };
  const allowed = goal.type === "Community / Cause"
    ? isCommunityAdmin(goal, actor)
    : goal.type === "Family"
      ? actor.role === "parent"
      : ["member", "parent"].includes(actor.role) && goal.members.includes(actor.name);
  if (!allowed) return { state, error: "Admin-only control: this demo profile cannot revoke the Goal Invite Code." };
  return revokeGoalInvite(state, inviteId);
}
