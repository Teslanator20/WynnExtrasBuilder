# Copy and voice

Interface copy is read consciously. That makes it the fastest tell in either direction: it gives a page away as generated more reliably than any CSS pattern, and it is also the cheapest UX improvement available, because bad copy costs the reader real effort every time they hit it.

Treat these as UX rules that happen to also remove tells. Every item below makes something measurably easier to read, scan, or act on. That is why they are worth applying, and it is also why "but a human could have written that" is not a defence.

## Contents
- [Punctuation](#punctuation)
- [The vocabulary blacklist](#the-vocabulary-blacklist)
- [Sentence shapes to delete](#sentence-shapes-to-delete)
- [Rewrite table](#rewrite-table)
- [Microcopy by surface](#microcopy-by-surface)
- [Scope](#scope)

---

## Punctuation

### Em dashes

**In UI copy: remove them.** Not because a human would not use one, but because reaching for an em dash means the sentence is carrying two clauses, and interface copy should not be carrying two clauses. A button label, an error, a tooltip, an empty state, a form hint: each of these is read in a fraction of a second by someone mid-task. If the sentence needs a dramatic pause, it is too long for the slot it is in.

The fix is almost never to swap in a different mark. It is to split or cut.

```
Bad:   Your changes were saved — but two files failed to upload.
Worse: Your changes were saved, but two files failed to upload.
Good:  Saved. Two files failed to upload.
```

```
Bad:  Connect your repository — we'll handle the rest.
Good: Connect your repository. We handle the rest.
Best: Connect a repository
```

This also removes a heavy tell for free. The em dash is the single most-named punctuation signal of generated text, so a page dense with them reads as machine-written to a growing share of visitors regardless of who actually wrote it.

**In long-form prose (blog posts, docs, changelogs): em dashes are legitimate.** Human writers have used them for centuries. What reads as generated is *density*, not presence. Roughly one per few hundred words is normal writing; one per paragraph is a fingerprint. If a long-form page is over that, cut most of them by splitting sentences, not by substituting semicolons, which reads worse.

### Other punctuation tells

- **Exclamation marks in system messages.** "Saved!" is the interface being pleased with itself. State the outcome.
- **Ellipses as a pause device.** Fine for genuine truncation and for in-progress labels ("Saving..."). Not as tone.
- **Rhetorical question openers.** "Tired of managing configs?" No reader has ever answered one of these.
- **Title Case On Buttons And Headings.** Sentence case is faster to read and is the modern default. Pick one and hold it everywhere; mixed casing across a nav is a visible inconsistency.
- **Ampersands standing in for "and"** outside genuine brand names or tight column headers.

---

## The vocabulary blacklist

Each of these words costs the reader time and tells them nothing. That is the UX case. The tell case is a bonus.

**Empty intensifiers:** seamlessly, effortlessly, blazingly, incredibly, truly, simply (as in "simply click"), just (as in "just log in").

The word "simply" is worth calling out. It tells someone struggling that the thing they are struggling with is easy, which is the exact opposite of help. Delete it in every instance without replacement.

**Corporate verbs:** leverage, utilize, unlock, empower, elevate, streamline, supercharge, revolutionize, delve, harness, facilitate.

Use, use, open, let, improve, speed up, and so on. Every one of these has a shorter Anglo-Saxon replacement that reads faster.

**Hollow adjectives:** robust, powerful, cutting-edge, next-generation, world-class, best-in-class, comprehensive, holistic, innovative, game-changing, state-of-the-art.

These are claims with no content. Replace with the specific fact that made you want to claim it, or delete.

**Filler openers:** "In today's fast-paced world", "Let's dive in", "Whether you're a X or a Y", "It's no secret that", "At the end of the day".

---

## Sentence shapes to delete

These are structural, so they survive word-level find-and-replace. They are the shapes that most reliably mark generated prose.

**The tricolon.** "Fast. Simple. Powerful." Three adjectives, no evidence, in a rhythm borrowed from advertising. Pick the one that is actually true and say how you know.

**"Not just X, but Y."** Also "It's not X. It's Y." A rhetorical escalation that adds emphasis without adding information.

**"X isn't about Y. It's about Z."** Same move, longer.

**The restating subhead.** The headline says something, the subhead says it again with more words. Either the subhead adds a new fact or it goes.

**Parallel triples in body copy.** "Built to be fast, designed to be simple, made to last." One clause carries the meaning; the other two are rhythm.

**"Whether you're a beginner or an expert."** A hedge that widens the audience by saying nothing to either.

**The apologetic error.** "We're sorry for the inconvenience" occupies the exact position where the recovery path belongs. Errors explain and instruct. They do not apologise.

---

## Rewrite table

| Slop | Human | Why it is better UX |
| --- | --- | --- |
| Seamlessly integrate your workflow | Connects to your GitHub repo | Names the actual integration, so the reader knows if it applies to them |
| Elevate your productivity | Fewer clicks to publish | A concrete claim the reader can check |
| Fast. Simple. Powerful. | Builds in under 200ms | One verifiable fact beats three unverifiable ones |
| Simply click Settings to get started | Open Settings | Shorter, and does not tell a stuck user their problem is easy |
| An error occurred. | Couldn't save. You're offline, so we'll retry when you reconnect. | Says what failed, whose fault it is, and what happens next |
| No items found. | No projects yet. Create one to get started. | Turns a dead end into the next action |
| Submit | Create project | Names the outcome, so the reader knows what the button will do |
| Learn more | See how routing works | Tells the reader where the link goes before they spend a click |
| Are you sure? | Delete 3 recordings? This can't be undone. | States the scope and the consequence, which is what the decision needs |
| Loading... | Loading recordings | Confirms the right thing is loading |
| Something went wrong! | Upload failed. The file is over the 25MB limit. | Gives the constraint, so the fix is obvious |

---

## Microcopy by surface

**Buttons** name the outcome, in the user's words, in sentence case. The verb stays constant across the whole flow: a button that says "Publish" produces a toast that says "Published." Consistent vocabulary is how people learn an interface without reading documentation.

**Labels** describe what the person controls, never how the system is built. Someone manages notifications, not webhook config.

**Placeholders** show an example of a valid value. They never repeat the label, and they never replace it.

**Hints** appear before the mistake, not after it. "Must include a number" shown at rest prevents an error; shown after submission it only reports one. Error prevention beats error messaging every time.

**Errors** say what happened, whether the person can fix it, and what to do. They do not use the word "invalid" without saying what would be valid.

**Empty states** say what belongs in the space and offer one clear way to put something there. This is usually the best onboarding surface an app has, and it is usually a grey "No data."

**Confirmations** state scope and reversibility. "Delete 3 items? This can't be undone" gives the decision what it needs. "Are you sure?" gives it nothing. Where undo is possible, prefer undo over confirmation entirely.

**Success messages** confirm the specific thing. "Project created" beats "Success!"

---

## Scope

Apply the strict version to interface copy: buttons, labels, errors, empty states, tooltips, toasts, nav, headings, form hints, confirmations.

Apply judgment to long-form: blog posts, docs, changelogs, about pages. Em dashes are fine there in normal density. The vocabulary blacklist still applies, since "leverage" is worse than "use" no matter where it appears.

Never rewrite user-generated content, quotes, legal text, or third-party copy.

And when in doubt, read it aloud. Anything you would not say to a person standing in front of you is probably slop. That test catches more than the rest of this file combined.
