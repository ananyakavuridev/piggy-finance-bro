import { useEffect, useMemo, useState } from "react";
import "./App.css";
import LandingPage from "./LandingPage";
import ChooseType from "./ChooseType";
import CreatePiggy from "./CreatePiggy";
import Dashboard from "./Dashboard";
import SavingsSimulator from "./components/SavingsSimulator";
import AchievementsView from "./components/AchievementsView";
import PiggyLetterView from "./components/PiggyLetterView";
import AskPiggyView from "./components/AskPiggyView";
import PiggyWrappedView from "./components/PiggyWrappedView";
import { Modal, PageHeader } from "./components/Common";
import {
  HomeView,
  GoalsView,
  WalletView,
  PassbookView,
  SettingsView,
} from "./components/DemoViews";
import {
  readDemoState,
  writeDemoState,
  resetDemoState,
  makeId,
  getDemoUserId,
  makeTransaction,
  appendTransaction,
  validateDemoTransaction,
  createGoalInviteCode,
  redeemGoalInvite,
  createWithdrawalRequest,
  recordApprovalVote,
  updateCommunityPolicy,
  removeCommunityMember,
  createCommunityGoalInvite,
  revokeGoalInviteAs,
  updateGoalDeadline,
  updateCommunityVerificationDocument,
  markCommunityGoalVerified,
  resolveCommunityMemberRequest,
} from "./demoStore";
import { getAmlReviewFlag, isCommunityAdmin } from "./finance";
import { useSound } from "./useSound";

const primaryNav = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "goals", label: "Goals", icon: "◉" },
  { id: "wallet", label: "Wallet", icon: "▣" },
  { id: "passbook", label: "Passbook", icon: "▤" },
  { id: "simulator", label: "Simulator", icon: "↗" },
];

const moreNav = [
  { id: "achievements", label: "Achievements", icon: "★" },
  { id: "wrapped", label: "Wrapped", icon: "◇" },
  { id: "letter", label: "Piggy Letter", icon: "✉" },
  { id: "chat", label: "Ask Piggy", icon: "…" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

function getDemoUserOptions(state, role) {
  const options = new Map();
  const add = (name) => {
    const cleanName = String(name || "").trim();
    if (cleanName && !options.has(cleanName)) options.set(cleanName, { name: cleanName, id: getDemoUserId(cleanName) });
  };
  if (role === "child") {
    state.familyRoster.filter((member) => member.role === "child" && member.status === "accepted")
      .forEach((member) => add(member.name));
  } else if (role === "parent") {
    state.familyRoster.filter((member) => member.role === "parent" && member.status === "accepted")
      .forEach((member) => add(member.name));
    state.goals.filter((goal) => goal.type === "Community / Cause")
      .forEach((goal) => add(goal.community?.organizer));
  } else if (role === "reviewer") {
    state.goals.filter((goal) => goal.type === "Community / Cause")
      .forEach((goal) => (goal.community?.admins || []).forEach((name) => add(name)));
  } else {
    state.goals.filter((goal) => ["Family", "Friends"].includes(goal.type))
      .forEach((goal) => goal.members.forEach((name) => add(name)));
    state.goals.filter((goal) => goal.type === "Community / Cause")
      .forEach((goal) => goal.members
        .filter((name) => !(goal.community?.admins || []).includes(name))
        .forEach(add));
  }
  if (!options.size) add(state.profile.name);
  return [...options.values()];
}

function App() {
  const initial = useMemo(() => readDemoState(), []);
  const [state, setState] = useState(initial.data);
  const [stage, setStage] = useState(initial.data.hasStarted ? "app" : "landing");
  const [selectedType, setSelectedType] = useState("Solo");
  const [activeView, setActiveView] = useState("home");
  const [activeGoalId, setActiveGoalId] = useState(initial.data.goals[0]?.id || null);
  const [showReset, setShowReset] = useState(false);
  const [showApprovals, setShowApprovals] = useState(false);
  const [showMobileMore, setShowMobileMore] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [approvalNotice, setApprovalNotice] = useState("");
  const { playClick } = useSound();

  useEffect(() => {
    writeDemoState(state);
  }, [state]);

  const updateState = (updater) => setState((current) => typeof updater === "function" ? updater(current) : updater);
  const play = () => {
    if (state.profile.soundEnabled) playClick();
  };

  const navigate = (view) => {
    if (state.profile.role === "child" && !["home", "goals", "passbook", "letter", "chat"].includes(view)) return;
    play();
    setActiveView(view);
    setShowMobileMore(false);
  };

  const startSaving = () => {
    play();
    updateState((current) => ({ ...current, hasStarted: true }));
    setStage("choose");
  };

  const createGoal = (goal) => {
    play();
    if (state.profile.role === "child") return;
    const { generatedInvites = [], familyRosterAdditions = [], ...savedGoal } = goal;
    updateState((current) => ({
      ...current,
      goals: [savedGoal, ...current.goals],
      inviteCodes: [...(current.inviteCodes || []), ...generatedInvites],
      familyRoster: [...(current.familyRoster || []), ...familyRosterAdditions],
      pendingApprovals: current.pendingApprovals || [],
    }));
    setActiveGoalId(goal.id);
    setStage("app");
    setActiveView("dashboard");
  };

  const openGoal = (goalId) => {
    const candidate = state.goals.find((goal) => goal.id === goalId);
    if (state.profile.role === "child" && candidate?.type !== "Family") return;
    setActiveGoalId(goalId);
    setActiveView("dashboard");
  };

  const roleLabel = ({
    child: "Child",
    member: "Member",
    reviewer: "Reviewer",
  })[state.profile.role] || "Parent";
  const profileOptions = getDemoUserOptions(state, state.profile.role);

  const setProfileUser = (id) => {
    const user = profileOptions.find((option) => option.id === id);
    if (!user) return;
    updateState((current) => ({ ...current, profile: { ...current.profile, id: user.id, name: user.name } }));
  };

  const setRole = (role) => {
    play();
    updateState((current) => {
      const options = getDemoUserOptions(current, role);
      let selected = options.find((user) => user.name === current.profile.name);
      if (role === "child" || role === "parent") selected = options[0] || selected;
      if (role === "member") selected = options.find((user) => user.name !== current.profile.name) || selected || options[0];
      if (role === "reviewer") {
        const organizerNames = current.goals.filter((goal) => goal.type === "Community / Cause").map((goal) => goal.community?.organizer);
        selected = options.find((user) => !organizerNames.includes(user.name)) || selected || options[0];
      }
      return selected
        ? { ...current, profile: { ...current.profile, role, id: selected.id, name: selected.name } }
        : { ...current, profile: { ...current.profile, role } };
    });
    if (role === "child") {
      const familyGoal = state.goals.find((goal) => goal.type === "Family" && !goal.closed);
      setActiveGoalId(familyGoal?.id || null);
      setActiveView(familyGoal ? "dashboard" : "goals");
    }
  };

  const addWalletFunds = (amount, reason = "") => {
    const validation = validateDemoTransaction(state, { type: "fund", amount, reason });
    if (!validation.valid) return { error: validation.error };
    let transaction;
    try {
      transaction = makeTransaction({
        state,
        type: "fund",
        amount,
        description: `Added simulated wallet funds${reason.trim() ? ` · ${reason.trim()}` : ""}`,
        user: state.profile.name,
        userId: state.profile.id,
        reason: reason.trim(),
      });
    } catch (error) {
      return { error: error.message };
    }
    updateState((current) => ({
      ...current,
      walletBalance: current.walletBalance + amount,
      transactions: appendTransaction(current, transaction),
    }));
    setCelebrationKey((key) => key + 1);
    return { error: null };
  };

  const depositToGoal = (goalId, amount, reason = "") => {
    const validation = validateDemoTransaction(state, { type: "deposit", amount, goalId, reason });
    if (!validation.valid) return { error: validation.error };
    const goal = state.goals.find((item) => item.id === goalId);
    if (state.profile.role === "child" && goal?.type !== "Family") {
      return { error: "Child demo profiles can only contribute to Family goals." };
    }
    let transaction;
    try {
      transaction = makeTransaction({
        state,
        type: "deposit",
        amount,
        description: `Goal contribution · Simulated Demo${reason.trim() ? ` · ${reason.trim()}` : ""}`,
        user: state.profile.name,
        userId: state.profile.id,
        reason: reason.trim(),
        goalId,
      });
    } catch (error) {
      return { error: error.message };
    }
    updateState((current) => {
      const isSolo = goal?.type === "Solo";
      return {
        ...current,
        walletBalance: isSolo ? Math.max(0, current.walletBalance - amount) : current.walletBalance,
        goals: current.goals.map((item) => item.id === goalId
          ? { ...item, savedAmount: Math.min(item.goal, item.savedAmount + amount) }
          : item),
        transactions: appendTransaction(current, transaction),
      };
    });
    setCelebrationKey((key) => key + 1);
    return { error: null };
  };

  const communityDocumentsChecked = (goal) => goal.community?.verificationStatus === "Simulated Verified" &&
    goal.community?.verificationDocuments?.length === 3 &&
    goal.community.verificationDocuments.every((document) => document.checked && document.filename);

  const canManageCommunityGoal = (goal, profile = state.profile) =>
    goal?.type !== "Community / Cause" || isCommunityAdmin(goal, profile);

  const enqueueWithdrawal = (goal, amount, { reason = "", closeGoal = false } = {}) => {
    if (!reason.trim()) return { error: "A reason note is required for every simulated withdrawal." };
    if (Number(amount) > 50000 && !reason.trim()) return { error: "A reason note is required for high-value withdrawals." };
    if (goal.type === "Community / Cause" && !reason.trim()) {
      return { error: "A reason / note is required for a Community / Cause disbursement request." };
    }
    if (goal.type === "Community / Cause" && !communityDocumentsChecked(goal)) {
      return { error: "Pending Verification · Complete the document checklist before requesting a disbursement." };
    }
    if (["Friends", "Family"].includes(goal.type) && !goal.members.includes(state.profile.name)) {
      return { error: "Only a listed goal member can request a group withdrawal." };
    }
    if (state.pendingApprovals.some((item) => item.status === "pending" &&
      item.goalId === goal.id && item.requestedById === state.profile.id &&
      Number(item.amount) === Number(amount))) {
      return { error: "An identical request is already waiting for approval." };
    }
    const result = createWithdrawalRequest(state, {
      goalId: goal.id,
      amount,
      reason: reason.trim(),
      requestedBy: state.profile.name,
      requestedById: state.profile.id,
      requestedRole: state.profile.role,
      closeGoal,
    });
    if (result.error) return { error: result.error };
    updateState(result.state);
    setShowApprovals(true);
    return { pending: true, error: null };
  };

  const withdrawFromGoal = (goalId, amount, reason = "") => {
    const goal = state.goals.find((item) => item.id === goalId);
    if (!goal || (state.profile.role === "child" && goal.type !== "Family")) return { error: "This goal is not available to the active demo role." };
    const validation = validateDemoTransaction(state, { type: "withdraw", amount, goalId, reason });
    if (!validation.valid) return { error: validation.error };

    if (goal.type === "Community / Cause") {
      return enqueueWithdrawal(goal, amount, { reason });
    }
    if (goal.type === "Friends" || goal.type === "Family") return enqueueWithdrawal(goal, amount, { reason });
    return executeWithdrawal(goal, amount, { reason });
  };

  const executeWithdrawal = (goal, amount, { reason = "", closeGoal = false, requestedBy = state.profile.name, requestedById = state.profile.id } = {}) => {
    let transaction;
    try {
      const reviewFlag = getAmlReviewFlag(state, {
        type: "withdraw",
        amount,
        user: requestedBy,
        userId: requestedById,
        goalId: goal.id,
      });
      transaction = makeTransaction({
        state,
        type: "withdraw",
        amount,
        description: `${closeGoal ? "Closed goal" : "Withdrew from savings goal"} · Simulated Demo${reason ? ` · ${reason}` : ""}`,
        user: requestedBy,
        userId: requestedById,
        goalId: goal.id,
        reason: reason.trim(),
        reviewFlag,
      });
    } catch (error) {
      return { error: error.message };
    }
    updateState((current) => ({
      ...current,
      walletBalance: current.walletBalance + amount,
      goals: current.goals.map((item) => item.id === goal.id
        ? { ...item, savedAmount: Math.max(0, item.savedAmount - amount), ...(closeGoal ? { closed: true } : {}) }
        : item),
      transactions: appendTransaction(current, transaction),
    }));
    return { pending: false, error: null };
  };

  const closeGoal = (goal, reason = "") => {
    if (state.profile.role === "child" && goal.type !== "Family") return { error: "Child demo profiles can only participate in Family goals." };
    if (goal.savedAmount <= 0) {
      if (goal.type === "Community / Cause" && !canManageCommunityGoal(goal)) {
        return { error: "Admin-only control: only a designated admin can close an empty Community / Cause goal." };
      }
      updateState((current) => ({ ...current, goals: current.goals.map((item) => item.id === goal.id ? { ...item, closed: true } : item) }));
      return { error: null };
    }
    if (goal.type === "Community / Cause" || goal.type === "Friends" || goal.type === "Family") {
      return enqueueWithdrawal(goal, goal.savedAmount, { reason, closeGoal: true });
    }
    return executeWithdrawal(goal, goal.savedAmount, { closeGoal: true, reason });
  };

  const generateInvite = (goalId, inviteRole, memberName = "") => {
    const goal = state.goals.find((item) => item.id === goalId);
    if (!goal) return { error: "Choose an existing goal first." };
    if (state.profile.role === "child") return { error: "Child demo profiles cannot generate Goal Invite Codes." };
    if (goal.type === "Family" && state.profile.role !== "parent") return { error: "Only a Parent can invite a child to a Family goal." };
    if (goal.type === "Community / Cause" && !canManageCommunityGoal(goal)) {
      return { error: "Admin-only control: only a designated admin can issue a Community / Cause Goal Invite Code." };
    }
    if (goal.type === "Community / Cause" && inviteRole === "trustee" && (goal.community.admins || []).length >= 3) {
      return { error: "This Community / Cause already has the maximum of three designated admins." };
    }
    if (goal.type === "Family" && !memberName.trim()) return { error: "Enter the child name before generating a code." };

    try {
      if (goal.type === "Community / Cause") {
        const result = createCommunityGoalInvite(state, goalId, state.profile, inviteRole);
        if (result.error) return { error: result.error };
        updateState(result.state);
        return { code: result.invite.code };
      }
      const invite = createGoalInviteCode({
        goalId,
        goalType: goal.type,
        role: inviteRole,
        createdBy: state.profile.name,
      });
      const child = goal.type === "Family" ? {
        id: makeId("child"),
        name: memberName.trim(),
        role: "child",
        demoId: `DEMO-CHILD-${makeId().slice(-6).toUpperCase()}`,
        status: "invited",
      } : null;
      updateState((current) => ({
        ...current,
        inviteCodes: [...current.inviteCodes, invite],
        familyRoster: child ? [...current.familyRoster, child] : current.familyRoster,
        goals: current.goals.map((item) => item.id === goalId && child
          ? { ...item, memberRecords: [...(item.memberRecords || []), child] }
          : item),
        pendingApprovals: current.pendingApprovals,
      }));
      return { code: invite.code };
    } catch (error) {
      return { error: error.message };
    }
  };

  const revokeInvite = (inviteId) => {
    const result = revokeGoalInviteAs(state, inviteId, state.profile);
    if (!result.error) updateState(result.state);
    return { error: result.error };
  };

  const redeemInvite = (rawCode, memberName) => {
    const invite = state.inviteCodes.find((item) => item.code === String(rawCode || "").trim().toUpperCase());
    if (state.profile.role === "child" && invite?.goalType !== "Family") {
      return { error: "Child demo profiles can only join Family goals." };
    }
    const redeemingName = state.profile.role === "child" ? state.profile.name : memberName || state.profile.name;
    const result = redeemGoalInvite(state, rawCode, redeemingName);
    if (result.state !== state) updateState(result.state);
    return { error: result.error };
  };

  const updateCommunityDocument = (goalId, documentId, changes) => {
    const result = updateCommunityVerificationDocument(state, goalId, documentId, changes, state.profile);
    if (!result.error) updateState(result.state);
    return { error: result.error };
  };

  const markCommunityVerified = (goalId) => {
    const result = markCommunityGoalVerified(state, goalId, state.profile);
    if (!result.error) updateState(result.state);
    return { error: result.error };
  };

  const editCommunityPolicy = (goalId, policy) => {
    const result = updateCommunityPolicy(state, goalId, policy, state.profile.id);
    if (!result.error) updateState(result.state);
    return { error: result.error };
  };

  const removeCommunityGoalMember = (goalId, memberId) => {
    const result = removeCommunityMember(state, goalId, memberId, state.profile.id);
    if (!result.error) updateState(result.state);
    return { error: result.error };
  };

  const resolveApproval = (approvalId, approved) => {
    const approval = state.pendingApprovals.find((item) => item.id === approvalId);
    if (!approval || approval.status !== "pending") return;
    const goal = state.goals.find((item) => item.id === approval.goalId);
    if (approval.type === "member_join") {
      const roleAllowed = goal?.type === "Family"
        ? state.profile.role === "parent"
        : goal?.type === "Friends"
          ? ["member", "parent"].includes(state.profile.role) && goal.members.includes(state.profile.name)
          : isCommunityAdmin(goal, state.profile);
      if (!roleAllowed) {
        setApprovalNotice("A different eligible demo group member or designated admin must review this join request.");
        return;
      }
      if (goal?.type === "Community / Cause") {
        const result = resolveCommunityMemberRequest(state, approvalId, state.profile, approved);
        if (result.error) {
          setApprovalNotice(result.error);
          return;
        }
        updateState(result.state);
        return;
      }
      updateState((current) => ({
        ...current,
        pendingApprovals: current.pendingApprovals.map((item) => item.id === approvalId ? { ...item, status: approved ? "accepted" : "declined", resolvedAt: new Date().toISOString() } : item),
        goals: current.goals.map((item) => item.id === approval.goalId
          ? {
            ...item,
            memberRecords: (item.memberRecords || []).map((member) => member.id === approval.member.id ? { ...member, status: approved ? "accepted" : "declined" } : member),
            members: approved && !item.members.includes(approval.member.name) ? [...item.members, approval.member.name] : item.members,
          }
          : item),
        familyRoster: current.familyRoster.map((member) => member.id === approval.member.id ? { ...member, status: approved ? "accepted" : "declined" } : member),
      }));
      return;
    }
    const roleAllowed = approval.type === "family_withdrawal"
      ? approval.requestedRole === "child"
        ? state.profile.role === "parent"
        : ["member", "parent"].includes(state.profile.role) &&
          goal?.members.includes(state.profile.name)
      : approval.type === "friends_withdrawal"
        ? ["member", "parent"].includes(state.profile.role) && goal?.members.includes(state.profile.name)
        : approval.type === "community_disbursement"
          ? isCommunityAdmin(goal, state.profile) && communityDocumentsChecked(goal)
          : false;
    if (!roleAllowed || !(approval.eligibleVoterIds || []).includes(state.profile.id)) {
      setApprovalNotice(approval.type === "community_disbursement"
        ? "Admin-only control: a different designated Community / Cause admin must vote."
        : "This demo profile is not an eligible voter for the request.");
      return;
    }
    const voteResult = recordApprovalVote(state, approvalId, state.profile.id, approved);
    if (voteResult.error) {
      setApprovalNotice(voteResult.error);
      return;
    }
    const votedRequest = voteResult.request;
    if (!approved || votedRequest.status !== "ready") {
      updateState(voteResult.state);
      setApprovalNotice(votedRequest.status === "declined"
        ? "The request was declined after the eligible voters' majority decision."
        : approved
          ? `${votedRequest.approvals.length} / ${votedRequest.requiredApprovals} approvals recorded.`
          : `${votedRequest.rejections.length} rejection recorded · Simulated Demo.`);
      return;
    }

    let transaction = null;
    if (approved && goal) {
      const validation = validateDemoTransaction(state, {
        type: "withdraw",
        amount: approval.amount,
        goalId: approval.goalId,
        reason: approval.reason,
      });
      if (!validation.valid) {
        setApprovalNotice(validation.error);
        return;
      }
      try {
        const reviewFlag = getAmlReviewFlag(state, {
          type: "withdraw",
          amount: approval.amount,
          user: approval.requestedBy,
          userId: approval.requestedById,
          goalId: approval.goalId,
        });
        transaction = makeTransaction({
          state,
          type: "withdraw",
          amount: approval.amount,
          description: `${approval.type === "community_disbursement" ? "Multi-admin-approved disbursement" : "Approved group withdrawal"} · Simulated Demo${approval.reason ? ` · ${approval.reason}` : ""}`,
          user: approval.requestedBy,
          userId: approval.requestedById,
          goalId: approval.goalId,
          reason: approval.reason,
          reviewFlag,
        });
      } catch (error) {
        setApprovalNotice(error.message);
        return;
      }
    }

    updateState((current) => {
      const nextApprovals = current.pendingApprovals.map((item) => item.id === approvalId
        ? {
          ...item,
          status: "approved",
          resolvedAt: new Date().toISOString(),
          reviewedBy: votedRequest.approvals.map((voterId) =>
            votedRequest.eligibleVoters.find((voter) => voter.id === voterId)?.name || voterId),
          approvals: votedRequest.approvals,
          rejections: votedRequest.rejections,
        }
        : item);

      return {
        ...current,
        pendingApprovals: nextApprovals,
        walletBalance: current.walletBalance + approval.amount,
        goals: current.goals.map((item) => item.id === approval.goalId
          ? { ...item, savedAmount: Math.max(0, item.savedAmount - approval.amount), ...(approval.closeGoal ? { closed: true } : {}) }
          : item),
        transactions: appendTransaction(current, transaction),
      };
    });
  };

  const resetAll = () => {
    const reset = resetDemoState();
    setState(reset);
    setActiveView("home");
    setActiveGoalId(reset.goals[0]?.id || null);
    setShowReset(false);
  };

  const extendGoalDeadline = (goalId, date) => {
    const result = updateGoalDeadline(state, goalId, date, state.profile);
    if (!result.error) updateState(result.state);
    return { error: result.error };
  };

  if (stage === "landing") {
    return <LandingPage state={state} onStart={startSaving} />;
  }

  if (stage === "choose") {
    return (
      <ChooseType
        allowedTypes={state.profile.role === "child" ? [] : null}
        onBack={() => setStage("app")}
        onSelectType={(type) => {
          if (state.profile.role === "child") return;
          play();
          setSelectedType(type);
          setStage("create");
        }}
      />
    );
  }

  if (stage === "create") {
    return (
      <CreatePiggy
        piggyType={selectedType}
        role={roleLabel}
        profileName={state.profile.name}
        friendGroups={state.friendGroups}
        familyRoster={state.familyRoster}
        onBack={() => setStage("choose")}
        onCreate={createGoal}
      />
    );
  }

  const activeGoal = state.goals.find((goal) => goal.id === activeGoalId) || state.goals[0] || null;
  const pending = state.pendingApprovals.filter((item) => item.status === "pending");
  const isChild = state.profile.role === "child";
  const visibleGoals = isChild ? state.goals.filter((goal) => goal.type === "Family") : state.goals;
  const visibleGoalIds = new Set(visibleGoals.map((goal) => goal.id));
  const scopedState = isChild
    ? {
      ...state,
      goals: visibleGoals,
      transactions: state.transactions.filter((transaction) => visibleGoalIds.has(transaction.goalId)),
      walletBalance: 0,
    }
    : state;
  const accessiblePrimaryNav = isChild
    ? primaryNav.filter((item) => ["home", "goals", "passbook"].includes(item.id))
    : primaryNav;
  const accessibleMoreNav = isChild
    ? moreNav.filter((item) => ["letter", "chat"].includes(item.id))
    : moreNav;
  const currentGoal = visibleGoals.find((goal) => goal.id === activeGoalId) || visibleGoals[0] || null;

  const canResolveApproval = (approval) => {
    const approvalGoal = state.goals.find((goal) => goal.id === approval.goalId);
    if (approval.type === "member_join") {
      if (approvalGoal?.type === "Family") return state.profile.role === "parent";
      if (approvalGoal?.type === "Friends") return ["member", "parent"].includes(state.profile.role) &&
        approvalGoal.members.includes(state.profile.name);
      return isCommunityAdmin(approvalGoal, state.profile);
    }
    if (approval.type === "family_withdrawal") {
      if (approval.requestedRole === "child") return state.profile.role === "parent" &&
        approval.eligibleVoterIds?.includes(state.profile.id) &&
        ![...(approval.approvals || []), ...(approval.rejections || [])].includes(state.profile.id);
      return ["member", "parent"].includes(state.profile.role) && approvalGoal?.members.includes(state.profile.name) &&
        approval.eligibleVoterIds?.includes(state.profile.id) &&
        ![...(approval.approvals || []), ...(approval.rejections || [])].includes(state.profile.id);
    }
    if (approval.type === "friends_withdrawal") return ["member", "parent"].includes(state.profile.role) &&
      approvalGoal?.members.includes(state.profile.name) && approval.eligibleVoterIds?.includes(state.profile.id) &&
      ![...(approval.approvals || []), ...(approval.rejections || [])].includes(state.profile.id);
    return approval.type === "community_disbursement" && isCommunityAdmin(approvalGoal, state.profile) &&
      approval.eligibleVoterIds?.includes(state.profile.id) &&
      ![...(approval.approvals || []), ...(approval.rejections || [])].includes(state.profile.id) &&
      communityDocumentsChecked(approvalGoal);
  };

  return (
    <div className="app-shell">
      <aside className="desktop-dock" aria-label="Primary navigation">
        <button type="button" className="dock-brand" onClick={() => navigate("home")} aria-label="PiggyLedger home">
          <span>P</span>
          <strong>PiggyLedger</strong>
        </button>
        <nav>
          {accessiblePrimaryNav.map((item) => (
            <button type="button" key={item.id} className={activeView === item.id ? "active" : ""} onClick={() => navigate(item.id)}>
              <span aria-hidden="true">{item.icon}</span><strong>{item.label}</strong>
            </button>
          ))}
          <p className="dock-label">More</p>
          {accessibleMoreNav.map((item) => (
            <button type="button" key={item.id} className={activeView === item.id ? "active" : ""} onClick={() => navigate(item.id)}>
              <span aria-hidden="true">{item.icon}</span><strong>{item.label}</strong>
            </button>
          ))}
        </nav>
        <button type="button" className="approvals-dock" onClick={() => setShowApprovals(true)}>
          <span>Pending approvals</span><strong>{pending.length}</strong>
        </button>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div className="mobile-brand">PiggyLedger <span>Demo</span></div>
          <div className="topbar-demo"><span aria-hidden="true">●</span> Simulated Demo</div>
          <label className="role-switcher">
            <span>Role</span>
            <select value={roleLabel} onChange={(event) => setRole(event.target.value.toLowerCase())}>
              <option>Parent</option>
              <option>Child</option>
              <option>Member</option>
              <option>Reviewer</option>
            </select>
          </label>
          <label className="user-switcher">
            <span>Demo user</span>
            <select value={state.profile.id} onChange={(event) => setProfileUser(event.target.value)}>
              {profileOptions.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select>
          </label>
          <button
            type="button"
            className={`sound-toggle ${state.profile.soundEnabled ? "enabled" : ""}`}
            onClick={() => updateState((current) => ({ ...current, profile: { ...current.profile, soundEnabled: !current.profile.soundEnabled } }))}
            aria-label={state.profile.soundEnabled ? "Mute sound" : "Enable sound"}
          >
            {state.profile.soundEnabled ? "♪" : "×"}
          </button>
        </header>

        <main className="app-content">
          {activeView === "home" && (
            <HomeView
              state={scopedState}
              role={roleLabel}
              activeGoal={currentGoal}
              celebrationKey={celebrationKey}
              onOpenGoals={() => navigate("goals")}
              onOpenGoal={openGoal}
              onOpenLetter={() => navigate("letter")}
              onDeposit={depositToGoal}
              onExtendDeadline={extendGoalDeadline}
              canManageGoal={canManageCommunityGoal}
            />
          )}
          {activeView === "goals" && (
            <GoalsView
              state={scopedState}
              role={roleLabel}
              onCreate={() => { if (!isChild) setStage("choose"); }}
              onOpenGoal={openGoal}
              onExtendDeadline={extendGoalDeadline}
              onCloseGoal={closeGoal}
              onRedeemInvite={redeemInvite}
              canManageGoal={canManageCommunityGoal}
            />
          )}
          {activeView === "dashboard" && currentGoal && (
            <div className="demo-view">
              <PageHeader
                eyebrow="Savings goal"
                title={currentGoal.name}
                description={`${currentGoal.type} mode · ${currentGoal.members?.length || 1} sample ${currentGoal.members?.length === 1 ? "member" : "members"} · Simulated Demo`}
                action={<button type="button" className="demo-secondary" onClick={() => navigate("goals")}>All goals</button>}
              />
              <Dashboard
                state={scopedState}
                goal={currentGoal}
                role={roleLabel}
                onDeposit={depositToGoal}
                onWithdraw={withdrawFromGoal}
                onOpenPassbook={() => navigate("passbook")}
                onExtendDeadline={extendGoalDeadline}
                onCloseGoal={closeGoal}
                onGenerateInvite={generateInvite}
                onRevokeInvite={revokeInvite}
                onUpdateCommunityDocument={updateCommunityDocument}
                onVerifyCommunity={markCommunityVerified}
                onUpdateCommunityPolicy={editCommunityPolicy}
                onRemoveCommunityMember={removeCommunityGoalMember}
                canManageCommunity={canManageCommunityGoal(currentGoal)}
                celebrationKey={celebrationKey}
              />
            </div>
          )}
          {!isChild && activeView === "wallet" && <WalletView state={state} onUpdateWallet={addWalletFunds} activeGoal={activeGoal} celebrationKey={celebrationKey} />}
          {activeView === "passbook" && <PassbookView state={scopedState} onOpenWallet={!isChild ? () => navigate("wallet") : null} />}
          {!isChild && activeView === "simulator" && <div className="demo-view"><PageHeader eyebrow="What-if" title="Savings simulator" description="Compare pacing without changing any balances." /><SavingsSimulator goals={state.goals} transactions={state.transactions} /></div>}
          {!isChild && activeView === "achievements" && <div className="demo-view"><PageHeader eyebrow="Milestones" title="Achievements" description="Unlocked only by real state in this demo." /><AchievementsView state={state} /></div>}
          {!isChild && activeView === "wrapped" && (
            <PiggyWrappedView
              state={state}
              soundEnabled={state.profile.soundEnabled}
              onMarkWrappedSeen={(key) => updateState((current) => ({
                ...current,
                seenWrappedKeys: [...new Set([...(current.seenWrappedKeys || []), key])],
              }))}
            />
          )}
          {activeView === "letter" && (
            <PiggyLetterView
              state={scopedState}
              goal={currentGoal}
              onSaveLetter={(letter) => updateState((current) => ({
                ...current,
                letters: [letter, ...current.letters.filter((item) => item.id !== letter.id)],
              }))}
            />
          )}
          {activeView === "chat" && (
            <AskPiggyView
              state={scopedState}
              goal={currentGoal}
              onUpdateChat={(goalId, messages) => updateState((current) => ({
                ...current,
                chats: { ...current.chats, [goalId]: messages },
              }))}
            />
          )}
          {!isChild && activeView === "settings" && (
            <SettingsView
              state={state}
              onNameChange={(name) => updateState((current) => ({ ...current, profile: { ...current.profile, name } }))}
              onSoundToggle={() => updateState((current) => ({ ...current, profile: { ...current.profile, soundEnabled: !current.profile.soundEnabled } }))}
              onReset={() => setShowReset(true)}
            />
          )}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {accessiblePrimaryNav.slice(0, 4).map((item) => (
          <button type="button" key={item.id} className={activeView === item.id ? "active" : ""} onClick={() => navigate(item.id)}>
            <span aria-hidden="true">{item.icon}</span><small>{item.label}</small>
          </button>
        ))}
        <button type="button" className={showMobileMore ? "active" : ""} onClick={() => setShowMobileMore(true)}>
          <span aria-hidden="true">···</span><small>More</small>
        </button>
      </nav>

      {showMobileMore && (
        <Modal title="More" onClose={() => setShowMobileMore(false)} className="mobile-more-modal">
          <div className="mobile-more-grid">
            {accessibleMoreNav.map((item) => (
              <button type="button" key={item.id} onClick={() => navigate(item.id)}><span>{item.icon}</span>{item.label}</button>
            ))}
          </div>
        </Modal>
      )}

      {showReset && (
        <Modal title="Reset demo data?" onClose={() => setShowReset(false)}>
          <p>This will replace goals, balances, approvals, letters, chat, and activity with the original sample data.</p>
          <div className="modal-actions">
            <button type="button" className="demo-secondary" onClick={() => setShowReset(false)}>Keep data</button>
            <button type="button" className="danger-button" onClick={resetAll}>Reset data</button>
          </div>
        </Modal>
      )}

      {showApprovals && (
        <Modal title="Pending approvals" onClose={() => setShowApprovals(false)} className="approval-modal">
          {approvalNotice && <p className="approval-notice" role="alert">{approvalNotice}</p>}
          {pending.length ? pending.map((approval) => (
            <article className="approval-item" key={approval.id}>
              <div>
                <strong>{approval.type === "member_join" ? "Join request" : approval.type === "community_disbursement" ? "Pending Community Disbursement" : "Pending withdrawal"}</strong>
                <span>{approval.goalName} · {approval.requestedBy}{approval.amount ? ` · ₹${approval.amount}` : ""}</span>
                {approval.reason && <span>Reason: {approval.reason}</span>}
                {approval.type !== "member_join" && (
                  <span>
                    {approval.approvals?.length || 0} / {approval.requiredApprovals || 1} approvals needed ·
                    {" "}Approved by: {(approval.approvals || []).map((voterId) =>
                      approval.eligibleVoters?.find((voter) => voter.id === voterId)?.name || voterId).join(", ") || "no one yet"}
                    {(approval.rejections || []).length > 0 && ` · Rejected by: ${approval.rejections.map((voterId) =>
                      approval.eligibleVoters?.find((voter) => voter.id === voterId)?.name || voterId).join(", ")}`}
                    {" "}· Simulated Demo
                  </span>
                )}
                {approval.type === "member_join" && approval.member?.demoId && <span>{approval.member.demoId} · Simulated Demo</span>}
              </div>
              {canResolveApproval(approval) ? (
                <div className="approval-actions">
                  <button type="button" className="demo-primary" onClick={() => { setApprovalNotice(""); resolveApproval(approval.id, true); }}>
                    {approval.type === "member_join" ? "Accept" : approval.type === "community_disbursement" ? "Add admin approval" : "Approve"}
                  </button>
                  <button type="button" className="demo-secondary" onClick={() => { setApprovalNotice(""); resolveApproval(approval.id, false); }}>
                    {approval.type === "member_join" ? "Decline" : "Decline request"}
                  </button>
                </div>
              ) : <span className="approval-wait">
                {[...(approval.approvals || []), ...(approval.rejections || [])].includes(state.profile.id)
                  ? "Your vote is already recorded"
                  : approval.type === "community_disbursement"
                    ? "Admin-only control · Waiting for a different designated admin"
                    : approval.type === "member_join" &&
                      state.goals.find((goal) => goal.id === approval.goalId)?.type === "Community / Cause"
                      ? "Admin-only control · A designated admin must review"
                      : approval.type === "friends_withdrawal"
                        ? "Waiting for an eligible goal member"
                        : approval.requestedRole === "child" ? "Waiting for a Parent" : "Waiting for an eligible Family member"}
              </span>}
            </article>
          )          ) : <p className="approval-empty">No pending approvals right now.</p>}
        </Modal>
      )}
    </div>
  );
}

export default App;
