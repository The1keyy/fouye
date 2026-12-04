# FOUYE — Usability test protocol (first-time players)

Phase 11G.9 · prepared 2026-12-04 · **status: not yet run.** No sessions have taken place; the results section at
the end is an empty template. Do not fill it with estimates — only with what real participants did.

Companion documents: the expert (heuristic) review in [USABILITY_EVALUATION.md](USABILITY_EVALUATION.md) and the
findings log in [UI_UX_AUDIT.md](../UI_UX_AUDIT.md) §12. This protocol tests what those cannot: whether people who
have never seen the game can actually use it and learn from it.

---

## 1. Goals

1. Can a first-time player learn the controls (arrow keys to move, W A S D as **action** keys) without help?
2. Can they find their way around the campus (minimap, campus map N, floor arrows)?
3. Do they understand what they did: what a load balancer, a firewall rule and a permission policy are for?
4. Which problems block or slow them down, and how severe are they?

**Pass criteria** (from TASKS.md 11G.9): ≥ 80 % success on the core tasks (T1–T6), mean SUS ≥ 70, and no open
severity-4 problem.

## 2. Participants

- **3–5 people** who have **never played FOUYE** and have not watched it being played. 5 participants typically
  reveal most of the major problems of an interface; 3 is the minimum worth running.
- Aim for a mix: at least one person who rarely plays PC games, at least one who plays WASD games regularly (the
  layout deliberately breaks that habit), and if possible one person who uses the keyboard only or prefers larger
  text / high contrast.
- No cloud or security background needed (the game is for beginners); note each person's background in the
  worksheet (none / some / professional).
- Adults (18+). If the course or university requires ethics review for studies with people, get that approval
  **before** the first session.

## 3. Ethics, consent and data

- Read the consent script (§ 5.1) and get a clear "yes" before starting. Participation is voluntary; anyone may
  stop at any time without giving a reason, and their data is then deleted on request.
- It is the **game** that is being tested, not the person. Say this explicitly.
- Identify participants only as **P1–P5**. Do not write names, e-mail addresses or other identifying details in
  the worksheets or in the repository.
- Screen or audio recording only with separate, explicit consent. Without it, take written notes only. Keep
  recordings off the repository and delete them after analysis.
- Report only aggregated or anonymised results.

## 4. Setup (before every session)

| Item | Setting |
|---|---|
| Build | Production build of the commit being tested: `npm run build` then `npx vite preview` (note the commit hash) |
| Browser | Desktop Chrome, full screen (F11 or the browser's full-screen mode); window at least 1280 × 720 |
| Machine | A laptop **on mains power** (on battery, macOS Low Power Mode caps the frame rate at 30 FPS) |
| Fresh state | Open DevTools → Application → Local Storage → clear the site, or run `localStorage.clear()` once in the console, then reload. The tutorial must start as for a new player. Close DevTools. |
| Settings | Defaults (Graphics quality High). Do not open Settings for the participant. |
| Input | Keyboard (and a mouse within reach — it is optional in the game; note if they use it) |
| Sound | Not yet implemented (Phase 12): don't mention it |
| Materials | This protocol, one printed worksheet per participant (§ 9), a timer, the SUS form (§ 8.3) |

Roles: **facilitator** (reads the script, gives tasks, stays neutral) and, if possible, a separate **note-taker**.
One person can do both; then note times on the worksheet immediately after each task.

Duration: about 45 minutes (5 intro, ~30 tasks, 10 questionnaires and interview).

## 5. Session script

### 5.1 Introduction and consent (read aloud)

> "Thank you for helping. I'm testing a game, not you — if something is confusing, that is exactly what I need to
> find out, and it's the game's fault, not yours. I'll ask you to do some tasks. Please think aloud while you play:
> say what you're looking at, what you're trying to do, and what you expect to happen. I mostly won't answer
> questions during the tasks, because I want to see how the game works without me; afterwards I'll answer
> everything. The session takes about 45 minutes, and you can stop at any time. I'll take notes but won't write
> down your name. [If recording:] May I record the screen and audio? It's only for my analysis and will be deleted
> afterwards. Is that all right with you?"

Record the answer. If they decline recording, continue with notes only.

### 5.2 Background (2 minutes)

Ask and note: How often do you play games on a computer? Which keys do you usually move with? Have you heard of
"the cloud", firewalls or access permissions before? (none / some / professional)

### 5.3 Think-aloud and the help policy

- If they go quiet for more than ~10 seconds: "What are you thinking right now?" — nothing more leading.
- If they ask a question: "What would you try?" or "What do you think it means?"
- **Assist** only when they are stuck for **2 minutes** on a task, or ask to give up. Give the smallest hint that
  unblocks them (e.g. "Look at the top right of the screen"), then record an **assist** for that task.
- Never touch the keyboard or mouse.

### 5.4 Tasks

Read each task card exactly as written. Start the timer when you finish reading; stop it when the success
condition is met, or when they give up / the time limit passes. After every task, ask the Single Ease Question
(§ 8.2).

## 6. The 10 tasks

T1–T6 are the **core tasks** (pass criterion ≥ 80 % success). Time limits are generous; going over is recorded as
a failure, not stopped abruptly unless the participant is frustrated.

| # | Task card (read aloud) | Success when | Limit | What it tests |
|---|---|---|---|---|
| T1 | "Start the game and follow the tutorial until it says you can explore on your own." | The tutorial's last step ("Explore on your own") is reached | 10 min | Onboarding; arrow keys vs W A S D; camera keys; map |
| T2 | "Go to the Web Servers." | "Arrived: Web Servers" appears (or they stand at the server racks and say so) | 4 min | Wayfinding: campus map (N), floor arrows, signs |
| T3 | "Find out what the load balancer does, and tell me in your own words." | They open its explanation (W or a terminal) **and** say it spreads requests across servers (or equivalent) | 4 min | Inspect, progressive disclosure, comprehension |
| T4 | "Send a test request and tell me whether it worked and how you know." | Request sent (F) and the result is described correctly (answered / blocked, and where) | 3 min | Feedback visibility |
| T5 | "Switch off one web server and tell me what happens to the traffic." | A server is switched off **and** they notice traffic goes to the other servers (network view A, labels or info card) | 5 min | Interaction + system status |
| T6 | "Go back to the place where you started the game." | Standing in the Central Hub / UMass Boston Plaza (any of: map, "Return to Central Hub", walking) | 3 min | Orientation, user control and freedom |
| T7 | "The firewall is letting attacks through. Fix it so that visitors still get in but attacks don't." | Test wave run with **0 attacks through and HTTPS allowed** (either the Recommended preset or their own rules) | 8 min | Security Console, rule order, error recovery |
| T8 | "Some people at the Identity vault can open doors they don't need. Fix it." | No principal is over-privileged (the "Too much access" warning no longer applies); jobs still work | 8 min | IAM tab, least privilege |
| T9 | "Make the text on the screen bigger." | Text size set to 125 % or 150 % | 2 min | Settings discoverability, accessibility |
| T10 | "Find the explanation of a word you learned today, then go back to the main menu." | Glossary opened from the pause menu, then Quit to Menu | 3 min | Pause menu, recall of learned terms |

Optional, only if time allows: "Without the map, walk to the Security Zone." (spatial learning).

## 7. Observation guide (what to write down)

Write the time (mm:ss) next to each observation.

| Watch for | Code | Example note |
|---|---|---|
| Pressed W, A, S or D to walk | **WASD** | "03:12 WASD ×3, read the hint, switched to arrows" |
| Hesitation > 10 s with no action | **H** | "05:40 H — didn't know how to close the map" |
| Wrong action / unexpected result | **E** (error) | "E opened the console instead of inspecting" |
| Asked the facilitator | **Q** | "Q: 'what is a load balancer?'" |
| Facilitator hint given | **A** (assist) | "A: 'look at the top right'" |
| Missed or ignored on-screen text | **M** | "M: dismissed the blocked-request toast unread" |
| Used the mouse | **Mouse** | note what for |
| Lost / disoriented | **L** | "L: turned around twice near the gate" |
| Positive reaction / insight | **+** | "+ 'oh, so the firewall checks top to bottom'" |
| Frustration | **−** | quote it |
| Camera trouble (inside walls, can't see player) | **C** | location |
| Bug, freeze, console error | **B** | what happened, time |

Also note which help sources they used: tutorial card, key help strip, toasts, minimap, campus map, floor arrows,
signs, inspect card, info terminals.

## 8. Measures

### 8.1 Per task

| Measure | How |
|---|---|
| **Completion** | S = success without help · P = success after an assist · F = failure / gave up / over the limit |
| **Time on task** | seconds from the end of the task card to success (record failures as "> limit") |
| **Errors** | count of E codes during the task |
| **WASD attempts** | count (T1 especially; whether they stop after the hint) |
| **Assists** | count of A codes |
| **SEQ** | Single Ease Question after the task (§ 8.2) |

Success rate per task = S / participants (P counted separately, reported as "with help").

### 8.2 Single Ease Question (after each task)

> "Overall, how easy or difficult was this task?" 1 = very difficult … 7 = very easy

### 8.3 System Usability Scale (after all tasks)

Ten statements, each answered 1 (strongly disagree) to 5 (strongly agree). Read them in this order and do not
reword them (they alternate positive and negative on purpose):

1. I think that I would like to use this system frequently.
2. I found the system unnecessarily complex.
3. I thought the system was easy to use.
4. I think that I would need the support of a technical person to be able to use this system.
5. I found the various functions in this system were well integrated.
6. I thought there was too much inconsistency in this system.
7. I would imagine that most people would learn to use this system very quickly.
8. I found the system very cumbersome to use.
9. I felt very confident using the system.
10. I needed to learn a lot of things before I could get going with this system.

**Scoring:** for odd items subtract 1 from the answer; for even items subtract the answer from 5. Add the ten
values and multiply by 2.5 → 0–100. Around 68 is average; the pass criterion here is a mean ≥ 70.

### 8.4 Comprehension check (after the SUS, 3 minutes)

Ask openly, write the answer down, and score it afterwards (correct / partly / not):

1. What does a load balancer do?
2. What happens to traffic when one web server is switched off?
3. In the firewall, if two rules could match a packet, which one decides?
4. Why shouldn't everybody get "FullAccess"?
5. What is one difference between the Compute Zone and the Security Zone?

### 8.5 Confidence and debrief (5 minutes)

- "How confident would you feel playing on your own now?" 1 (not at all) – 5 (very)
- "What was the most confusing moment?" · "What did you like most?" · "If you could change one thing, what would
  it be?"
- Then answer their questions and thank them.

## 9. Participant worksheet (copy one per participant)

```
Participant: P__   Date: ________   Build (commit): ________   Machine / screen: __________________
Mains power: yes / no   Browser: ____________   Recording consent: yes / no
Background — PC gaming: never / sometimes / often · usual movement keys: WASD / arrows / other
             Cloud / security knowledge: none / some / professional

Task | Result S/P/F | Time (s) | Errors | WASD | Assists | SEQ 1–7 | Notes (codes + times)
-----|--------------|----------|--------|------|---------|---------|---------------------------------
T1   |              |          |        |      |         |         |
T2   |              |          |        |      |         |         |
T3   |              |          |        |      |         |         |
T4   |              |          |        |      |         |         |
T5   |              |          |        |      |         |         |
T6   |              |          |        |      |         |         |
T7   |              |          |        |      |         |         |
T8   |              |          |        |      |         |         |
T9   |              |          |        |      |         |         |
T10  |              |          |        |      |         |         |

SUS answers (1–5):  1__ 2__ 3__ 4__ 5__ 6__ 7__ 8__ 9__ 10__    SUS score: ____
Comprehension (C / P / N):  Q1__ Q2__ Q3__ Q4__ Q5__
Confidence (1–5): __
Most confusing: _______________________________________________
Liked most: ___________________________________________________
Would change: _________________________________________________
Bugs / console errors seen: ____________________________________
```

## 10. Analysis

1. Per task: success rate (S only and S + P), median time, total errors, total assists, mean SEQ.
2. Per participant: SUS score; then the mean and range across participants.
3. List every distinct problem observed. For each: how many participants hit it, the task, the evidence (codes,
   quotes) and a **severity** on the same 0–4 scale as UI_UX_AUDIT.md:
   0 not a problem · 1 cosmetic · 2 minor · 3 major (slows or confuses, worth fixing first) · 4 catastrophic
   (blocks the task).
4. Compare with the expert review: which predicted problems were confirmed, which didn't matter to real players,
   and which new ones appeared. Add new problems to UI_UX_AUDIT.md as U1, U2, … with their severity.
5. Check the pass criteria (§ 1). Fix severity 4 and 3 problems first, then re-test those tasks with new
   participants.

## 11. Results

**No sessions have been run yet.** Fill this in only from real sessions.

| | P1 | P2 | P3 | P4 | P5 | Summary |
|---|---|---|---|---|---|---|
| Core-task success (T1–T6, S) | | | | | | |
| All tasks (S / P / F) | | | | | | |
| SUS | | | | | | mean: |
| Comprehension (of 5) | | | | | | |
| Confidence (1–5) | | | | | | |

Problems found (severity, participants affected, evidence): —
