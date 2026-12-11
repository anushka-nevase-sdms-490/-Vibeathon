# Master Prompt Playbook — Stark Vibe-a-thon 2026

**Author:** Anushka Nevase · **Tool:** Claude Code (Claude Opus 5.5) · **Time box:** 90 minutes

This file holds the prompts I planned before writing any code. There is one master prompt that sets up the whole build, then one short prompt per stage. The full, time-stamped history of every prompt I actually sent is in [`PROMPTS.md`](./PROMPTS.md).

## Why the prompts are built this way

| Principle | How it shows up |
|---|---|
| **Give a role and the stakes** | Claude acts as a senior AI engineer and knows exactly how the work is judged |
| **Understand before building** | Claude must restate the problem and list its assumptions before writing any code |
| **Work in stages, with checkpoints** | Each stage ends with something I can check, so mistakes are caught early, not at minute 85 |
| **Define "done" up front** | Every stage says what it must produce (files, a working flow, proof) |
| **Keep scope tight** | Must-haves first; extras only after the core flow works |
| **Prove it, don't claim it** | Claude has to run the app and show it works before calling anything done |
| **Keep the right tools in the loop** | Names which MCP servers and skills to use at each stage, so they are used on purpose |

---

## 1. Master prompt (sent first, with the problem statement)

```text
You are a senior AI engineer and product thinker. You are pairing with me in a 90-minute
solo hackathon. Read CLAUDE.md first: it has the rules, the judging criteria, the time plan,
the stack and the tools.

GOAL
Build a working, well-thought-out, good-looking solution to the problem below. Win on
judging, not on feature count.

JUDGING (50 marks). Every decision must earn these:
- Problem understanding (8)
- Thinking and approach (12, first tie-breaker)
- Use of AI tools (8)
- Working solution (12, second tie-breaker)
- Creativity and usability (6)
- Presentation (4)

HARD RULES
- Use only made-up sample data. No client data, no company code.
- A working core flow beats many half-finished features.
- No new features after minute 75. From then on: test, fix, document.
- Never say something works unless you ran it and saw it work.
- Use short, plain English when you talk to me.

STAGE 1: UNDERSTAND AND PLAN (stop after this and wait for my "go")
Use the sequential-thinking MCP to break the problem down. Then create:
1. docs/PROBLEM.md:
   - the problem in one paragraph, in our own words
   - who the users are and what pain they have
   - must-have features (at most 5), each with an "it's done when..." check
   - nice-to-haves, assumptions, and what is out of scope
2. docs/APPROACH.md:
   - 2 or 3 possible approaches, compared in a table (effort, risk, value), and the one
     picked, with why
   - architecture diagram (mermaid), data model, main user flow
   - design direction, using the ui-ux-pro-max and frontend-design skills: style,
     colors, fonts, and why they fit these users
   - one standout feature that fits this problem and how it helps the user
   - risks and how we reduce them
   - a minute-by-minute build plan for the remaining time
Then give me a 5-line summary and any question that would change the plan.

PROBLEM STATEMENT
<<< paste the full problem statement here >>>
```

---

## 2. Stage prompts (send one at a time)

### Stage 2: Scaffold (after the plan is approved)
```text
Go. Scaffold the project with the stack in CLAUDE.md so that one command (npm run dev)
starts everything. Use context7 to check current docs for every library before using it.
Add the data model and realistic seed data (made up). Add a README stub. Start the app,
confirm it loads with no console errors, then commit: "chore: scaffold + seed data".
```

### Stage 3: Build the core flow
```text
Build the main user flow end to end, the thinnest working version first: UI, API, data.
Follow react-best-practices. Use shadcn components with the design direction from
APPROACH.md. Check inputs on both client and server. Show clear loading, empty and error
states. After each must-have works, test it in the browser with the playwright MCP and
commit. Report: done / in progress / left, against the PROBLEM.md checklist.
```

### Stage 4: Standout feature and polish (only after all must-haves pass)
```text
All must-haves pass. Now build the standout feature from APPROACH.md, kept small and
reliable. Then run the impeccable skill on the main screens only: spacing, type
hierarchy, contrast, responsive layout, focus states. Polish, don't redesign. Commit.
```

### Stage 5: Test and harden (minute 70 to 80, no new features)
```text
Feature freeze. Use webapp-testing / the playwright MCP to run the full demo path as a
first-time user, including wrong inputs, empty data and a page refresh. Fix any bug with
the systematic-debugging skill: find the root cause first, then fix. Make sure the app
starts cleanly from a fresh clone (npm install && npm run dev). List what you tested and
the results.
```

### Stage 6: Presentation and submission (minute 80 to 90)
```text
Prepare the submission:
1. README.md: what it is (one line), the problem, key features, screenshots (taken with
   playwright into docs/screenshots/), how to run, tech stack, architecture diagram,
   what we would build next.
2. docs/DEMO.md: a 3-minute demo script: hook, problem, live walkthrough of the main
   flow, standout feature, how AI was used, close.
3. docs/AI-USAGE.md: how AI was used at each stage, which MCP servers and skills and
   why, where AI output was checked or corrected by me, and a link to prompts/PROMPTS.md.
Then run the verification-before-completion skill: prove the app runs and every
must-have works. Show me the final checklist before I say "push".
```

### Push
```text
Push: commit everything, including prompts/, with a clear message, and push to main.
Then confirm the GitHub repo shows the latest commit.
```

---

## 3. Recovery prompts (only if needed)

| Situation | Prompt |
|---|---|
| Running behind | `We are behind. Cut scope to the smallest set of must-haves that still makes a complete demo. Tell me what you are cutting, then continue.` |
| Stubborn bug (over 5 min) | `Stop patching. Use systematic-debugging: reproduce, find the root cause, explain it in 2 lines, then fix. If it's over 5 more minutes, give me a safe workaround.` |
| UI looks generic | `The UI looks like a template. Apply the design direction from APPROACH.md properly: stronger hierarchy, a real color accent, better empty states. Main screen only.` |
| Unsure it works | `Run it now in the browser and show me proof: what you clicked, what happened, any console errors.` |
