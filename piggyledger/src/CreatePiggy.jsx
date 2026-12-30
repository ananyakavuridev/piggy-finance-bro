import { useEffect, useState } from "react";
import "./CreatePiggy.css";
import { createGoalInviteCode, getDemoUserId, makeId } from "./demoStore";
import { Field } from "./components/Common";
import { isValidGoalDate, todayISO } from "./finance";

const verificationDocumentLabels = [
  "Registration / ID Proof",
  "Hospital Estimate / Cause Proof",
  "Purpose Statement",
];

function CreatePiggy({
  piggyType,
  onCreate,
  onBack,
  role,
  profileName = "Alex",
  friendGroups = [],
  familyRoster = [],
}) {
  const [goalId] = useState(() => makeId("goal"));
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const [date, setDate] = useState("");
  const [minimumDate] = useState(todayISO());
  const [members, setMembers] = useState(() => {
    if (piggyType === "Family") return familyRoster.filter((member) => member.status === "accepted").map((member) => member.name);
    if (piggyType === "Friends" && friendGroups[0]) return friendGroups[0].members;
    return [profileName];
  });
  const [selectedGroup, setSelectedGroup] = useState(piggyType === "Friends" ? friendGroups[0]?.id || "" : "");
  const [pendingChildren, setPendingChildren] = useState([]);
  const [newChildName, setNewChildName] = useState("");
  const [purpose, setPurpose] = useState("");
  const adminRoster = [...new Set([
    ...familyRoster.filter((member) => member.status === "accepted").map((member) => member.name),
    ...friendGroups.flatMap((group) => group.members),
    profileName,
  ])].filter((member) => member !== profileName);
  const [coAdminNames, setCoAdminNames] = useState(() => adminRoster.slice(0, 2));
  const [verificationDocuments, setVerificationDocuments] = useState(() => verificationDocumentLabels.map((label, index) => ({
    id: `verification-${index + 1}`,
    label,
    filename: "",
    checked: false,
  })));
  const [beneficiaryType, setBeneficiaryType] = useState("Organization");
  const [verificationStatus, setVerificationStatus] = useState("Pending Review");
  const [surplusPolicy, setSurplusPolicy] = useState("Refund to wallet");
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onBack?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onBack]);

  const toggleMember = (member) => {
    setMembers((current) => current.includes(member)
      ? current.filter((item) => item !== member)
      : [...current, member]);
  };

  const toggleCoAdmin = (member) => {
    setCoAdminNames((current) => current.includes(member)
      ? current.filter((item) => item !== member)
      : current.length < 2 ? [...current, member] : current);
  };

  const selectFriendGroup = (groupId) => {
    const group = friendGroups.find((item) => item.id === groupId);
    setSelectedGroup(groupId);
    if (group) setMembers([...group.members]);
  };

  const addChild = () => {
    const clean = newChildName.trim();
    if (!clean || role.toLowerCase() !== "parent") {
      setError("Only a Parent can add a child and generate a demo code.");
      return;
    }
    if ([...members, ...pendingChildren.map((child) => child.name)].some((member) => member.toLowerCase() === clean.toLowerCase())) {
      setError("That family member is already listed.");
      return;
    }
    const child = {
      id: makeId("child"),
      name: clean,
      role: "child",
      demoId: `DEMO-CHILD-${makeId().slice(-6).toUpperCase()}`,
      status: "invited",
    };
    const invite = createGoalInviteCode({
      goalId,
      goalType: "Family",
      role: "child",
      createdBy: profileName,
    });
    setPendingChildren((current) => [...current, { ...child, invite }]);
    setNewChildName("");
    setError("");
  };

  const submit = (event) => {
    event.preventDefault();
    const target = Number(goal);
    if (!name.trim()) {
      setError("Give the goal a name.");
      return;
    }
    if (!Number.isFinite(target) || target <= 0) {
      setError("Enter a target amount greater than zero.");
      return;
    }
    if (date && !isValidGoalDate(date)) {
      setError("Choose today or a future date for this simulated goal.");
      return;
    }
    if (piggyType === "Friends" && (members.length < 2 || members.length > 6)) {
      setError("Choose between 2 and 6 sample members for a Friends goal.");
      return;
    }
    const communityAdmins = piggyType === "Community / Cause" ? [profileName, ...coAdminNames] : [];
    if (piggyType === "Community / Cause") {
      if (!profileName.trim() || !purpose.trim()) {
        setError("Add the purpose of funds.");
        return;
      }
      if (coAdminNames.length < 1 || coAdminNames.length > 2 ||
        new Set(communityAdmins.map((value) => value.toLocaleLowerCase())).size !== communityAdmins.length ||
        coAdminNames.some((value) => !adminRoster.includes(value))) {
        setError("Choose one or two distinct co-admins from the available demo roster.");
        return;
      }
      if (verificationStatus === "Simulated Verified" &&
        !verificationDocuments.every((document) => document.checked && document.filename)) {
        setError("Mark all three document filenames as checked before choosing Simulated Verified.");
        return;
      }
    }

    onCreate({
      id: goalId,
      name: name.trim(),
      goal: target,
      savedAmount: 0,
      date,
      type: piggyType,
      members: piggyType === "Solo" ? [profileName] : piggyType === "Community / Cause" ? [profileName, ...coAdminNames] : members,
      memberRecords: [
        ...(piggyType === "Community / Cause"
          ? [
            { id: makeId("organizer"), name: profileName, role: "organizer", status: "accepted" },
            ...coAdminNames.map((member) => ({ id: makeId("admin"), name: member, role: "trustee", status: "accepted" })),
          ]
          : members.map((member) => ({ id: makeId("member"), name: member, status: "accepted" }))),
        ...pendingChildren.map((child) => ({
          id: child.id,
          name: child.name,
          role: child.role,
          demoId: child.demoId,
          status: child.status,
        })),
      ],
      createdAt: new Date().toISOString(),
      community: piggyType === "Community / Cause"
        ? {
          organizer: profileName,
          purpose: purpose.trim(),
          beneficiaryType,
          verificationStatus,
          surplusPolicy,
          admins: communityAdmins,
          adminIds: communityAdmins.map(getDemoUserId),
          verificationDocuments,
        }
        : null,
      generatedInvites: pendingChildren.map((child) => child.invite),
      familyRosterAdditions: pendingChildren.map((child) => ({
        id: child.id,
        name: child.name,
        role: child.role,
        demoId: child.demoId,
        status: child.status,
      })),
    });
  };

  return (
    <main className="create-page">
      <form className="create-box" onSubmit={submit}>
        <button type="button" className="create-back" onClick={onBack}>← Back / Cancel</button>
        <p className="create-kicker">New {piggyType} goal · Simulated Demo</p>
        <h1>Create your Piggy</h1>
        <Field label="Goal name" placeholder="A new bicycle" value={name} onChange={(event) => setName(event.target.value)} />
        <Field label="Target amount (₹)" type="number" min="1" step="1" placeholder="10000" value={goal} onChange={(event) => setGoal(event.target.value)} />
        <Field label="Target date" type="date" min={minimumDate} value={date} onChange={(event) => setDate(event.target.value)} />

        {(piggyType === "Family" || piggyType === "Friends") && (
          <section className="member-builder">
            <h2>{piggyType === "Family" ? "Family roster" : "Friend group"}</h2>
            {piggyType === "Friends" && friendGroups.length > 0 && (
              <Field label="Use a saved Friend Group">
                <select value={selectedGroup} onChange={(event) => selectFriendGroup(event.target.value)}>
                  <option value="">Choose a group</option>
                  {friendGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
              </Field>
            )}
            <div className="member-select-list">
              {(piggyType === "Family" ? familyRoster.filter((member) => member.status === "accepted") : [...new Set(friendGroups.flatMap((group) => group.members).concat(members))].map((member) => ({ id: member, name: member }))).map((member) => (
                <label key={member.id || member.name} className="member-select">
                  <input type="checkbox" checked={members.includes(member.name)} onChange={() => toggleMember(member.name)} />
                  <span>{member.name}</span>
                  {member.demoId && <small>{member.demoId} · Simulated Demo</small>}
                </label>
              ))}
            </div>
            <p className="invite-security-note">Demo security model: codes expire in 24h and burn after one use, stored locally in your browser.</p>
            {piggyType === "Family" && role.toLowerCase() === "parent" && (
              <div className="add-child-block">
                <label>
                  <span>Child name</span>
                  <input value={newChildName} onChange={(event) => setNewChildName(event.target.value)} placeholder="Add a child" />
                </label>
                <button type="button" onClick={addChild}>Add Child (Generate Demo Code)</button>
                {pendingChildren.map((child) => (
                  <p className="generated-child-code" key={child.id}>
                    {child.name} · {child.demoId} · Goal Invite Code: <strong>{child.invite.code}</strong> · Simulated Demo
                  </p>
                ))}
              </div>
            )}
          </section>
        )}

        {piggyType === "Community / Cause" && (
          <section className="community-fields">
            <h2>Cause details · Simulated Demo</h2>
            <Field label="Creator / lead admin · Simulated Demo" value={profileName} readOnly />
            <Field label="Purpose / use of funds" value={purpose} onChange={(event) => setPurpose(event.target.value)} />
            <fieldset className="verification-documents">
              <legend>Designated admins · creator plus 1–2 co-admins</legend>
              <p>Choose only from the saved demo roster. Two distinct admin approvals are required for disbursements.</p>
              <div className="member-select-list">
                {adminRoster.map((member) => (
                  <label key={member} className="member-select">
                    <input type="checkbox" checked={coAdminNames.includes(member)} onChange={() => toggleCoAdmin(member)} />
                    <span>{member}</span>
                  </label>
                ))}
              </div>
              <small>{coAdminNames.length} co-admin{coAdminNames.length === 1 ? "" : "s"} selected</small>
            </fieldset>
            <Field label="Beneficiary type">
              <select value={beneficiaryType} onChange={(event) => setBeneficiaryType(event.target.value)}>
                <option>Organization</option>
                <option>Medical / Surgery</option>
                <option>Community Drive</option>
              </select>
            </Field>
            <Field label="Verification status · Simulated Demo">
              <select value={verificationStatus} onChange={(event) => setVerificationStatus(event.target.value)}>
                <option>Pending Review</option>
                <option disabled={!verificationDocuments.every((document) => document.checked && document.filename)}>Simulated Verified</option>
              </select>
            </Field>
            <fieldset className="verification-documents">
              <legend>Simulated Verification Documents · filenames only</legend>
              {verificationDocuments.map((document) => (
                <label key={document.id} className="verification-document">
                  <span>{document.label}</span>
                  <input
                    type="file"
                    aria-label={`${document.label} filename`}
                    onChange={(event) => {
                      const filename = event.target.files?.[0]?.name || "";
                      setVerificationDocuments((current) => current.map((item) => item.id === document.id
                        ? { ...item, filename, checked: false }
                        : item));
                    }}
                  />
                  <small>{document.filename || "No filename selected. File contents are not stored."}</small>
                  <input
                    type="checkbox"
                    aria-label={`${document.label} checked for this demo`}
                    checked={document.checked}
                    disabled={!document.filename}
                    onChange={(event) => setVerificationDocuments((current) => current.map((item) => item.id === document.id
                      ? { ...item, checked: event.target.checked }
                      : item))}
                  />
                </label>
              ))}
            </fieldset>
            <Field label="Surplus / deadline policy">
              <select value={surplusPolicy} onChange={(event) => setSurplusPolicy(event.target.value)}>
                <option>Refund to wallet</option>
                <option>Extend deadline</option>
                <option>Transfer to backup cause</option>
              </select>
            </Field>
            <p className="invite-security-note">Verification badges and document checks are Simulated Demo metadata only, not KYC or evidence of real-world verification.</p>
          </section>
        )}

        {error && <p className="create-error" role="alert">{error}</p>}
        <button type="submit" className="create-submit">Create Simulated Goal</button>
      </form>
    </main>
  );
}

export default CreatePiggy;
