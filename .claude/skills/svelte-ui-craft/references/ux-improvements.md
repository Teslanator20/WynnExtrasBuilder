# UX improvements

Visual de-slopping and UX work are not the same job, and the second one matters more. A generated interface is usually *pretty and thoughtless*: it looks coherent because the model knows what components look like, and it works badly because nobody traced what a person is actually trying to do.

So the tells and the friction have the same root cause, which is absence of decision, but they need different fixes. Removing a gradient does not shorten anyone's path to the thing they came for.

Do this pass **before** the visual craft pass. Structural fixes change what needs polishing, and polishing a flow that should not exist is wasted work.

## Contents
- [Find the friction](#find-the-friction)
- [Fewer steps](#fewer-steps)
- [Better defaults](#better-defaults)
- [Prevent errors instead of reporting them](#prevent-errors-instead-of-reporting-them)
- [Undo beats confirm](#undo-beats-confirm)
- [Perceived speed](#perceived-speed)
- [Progressive disclosure](#progressive-disclosure)
- [Recognition over recall](#recognition-over-recall)
- [Mobile ergonomics](#mobile-ergonomics)
- [Consistency](#consistency)
- [The audit questions](#the-audit-questions)

---

## Find the friction

Pick the two or three things people actually come to this site to do. Write each one out as a numbered sequence of what the user must click, type, read, decide, or wait for, from landing to done.

Then count. Every step is a place to lose someone. This exercise takes ten minutes and finds more real problems than any amount of component-level review, because it is the one thing a model generating components never does.

For each step, ask: is this step necessary, or is it here because it was easy to build? Common answers that mean "delete it":

- A confirmation for something reversible
- A field the system could infer or remember
- An interstitial page that only says "click here to continue"
- A choice presented before the user has enough information to make it
- A signup wall in front of something that could be tried first

---

## Fewer steps

**Collapse multi-step forms that do not need steps.** Three short screens are worse than one short form. Steps are justified when there is genuine branching, when the input is long enough to need saving, or when later fields depend on earlier answers. They are not justified because a wizard looked more designed.

**Cut fields.** Every optional field on a form is a tax on everyone who fills it in. If the data is not used within the next month, do not collect it.

**Combine or infer.** First name plus last name is usually one field. Country is usually inferable. A date is usually today.

**Make the primary action reachable without scrolling** on the surfaces where it is the point.

**Let people start before they commit.** If a tool can show its value without an account, let it. Account creation moved to the point where it is genuinely needed converts better and annoys people less.

---

## Better defaults

The default is what most people will ship with, so it is the most consequential design decision on any screen with options.

- Preselect the choice that is right for most people, and make it visibly the recommended one.
- Sort by what people most often want first, not by database order.
- Remember the last choice where repeating it is likely.
- Prefill anything already known.
- Set focus on the first meaningful field when a form or dialog opens.
- Choose sensible input types and `autocomplete` values. On mobile this alone is a large chunk of usability.

A well-chosen default removes a decision. A decision removed is faster than a decision made easier.

---

## Prevent errors instead of reporting them

An error message is a failure that already happened. Design so it cannot.

- **Constrain the input.** A date picker cannot produce an invalid date. A dropdown cannot produce a typo.
- **State the rule before the mistake.** "At least 8 characters" shown at rest prevents the error; shown after submission it only reports it.
- **Validate on blur, not on keystroke.** Errors appearing while someone is mid-word are hostile and interrupt typing.
- **Accept messy input.** Strip spaces from card numbers and IBANs, accept phone numbers in any format, trim whitespace, treat email as case-insensitive. Rejecting input the system could easily normalise is the machine making its problem into the user's problem.
- **Never clear a form on a failed submit.** This is the single most infuriating thing a form can do.
- **Disable actions that cannot succeed**, and say why. A disabled button with no explanation reads as broken.

---

## Undo beats confirm

Confirmation dialogs get clicked through. People learn the shape of them and dismiss them without reading, which means they protect against almost nothing while taxing every legitimate action.

Prefer: perform the action immediately, then offer undo in a toast for a generous window.

Keep confirmation only for things that are genuinely irreversible or expensive: permanent deletion, sending something to other people, spending money. When you do confirm, state the scope and the consequence ("Delete 3 recordings? This can't be undone") and label the button with the action, not with "OK".

---

## Perceived speed

How fast something feels matters more than how fast it is.

- **Respond to input within 100ms**, even if only with a pressed state. Anything slower feels broken regardless of what happens next.
- **Skeletons matching the real layout** beat spinners, because nothing moves when the content arrives.
- **Below 300ms, show nothing.** A flash of loading state is worse than a brief pause.
- **Optimistic updates** for actions that almost always succeed. Show the result immediately, reconcile quietly, roll back visibly if it fails.
- **Stream what you can.** SvelteKit resolves promises from `load` progressively, so a slow query does not have to block the whole page.
- **Prefetch on hover or intent.** SvelteKit's `data-sveltekit-preload-data` makes most navigations feel instant for the cost of one attribute.
- **Never let layout shift after load.** Reserve space for images, ads, and async content. Shift is the most-felt performance problem and the easiest to fix.

---

## Progressive disclosure

Show what most people need. Put the rest one clear step away.

- Advanced settings live behind a labelled disclosure, not on the main screen.
- Long content gets a summary with an expansion, not a wall.
- The first run of anything shows less than the tenth.

The failure mode in the other direction is real: hiding something people need daily behind a menu is worse than a slightly busier screen. The test is frequency, not tidiness.

---

## Recognition over recall

People should never have to remember something the interface could show them.

- Show the current state, do not make people infer it from what they clicked.
- Keep the selected filters visible, with a one-click clear.
- Put the search term back in the box on the results page.
- Show breadcrumbs or a clear location marker on anything nested.
- Label icons, or at minimum give them tooltips and `aria-label`. An icon-only toolbar is a memory test.
- Preserve state across navigation. Losing filters or scroll position on back is a common and severe SvelteKit-specific regression, since client routing does not restore it for free.

---

## Mobile ergonomics

- **Primary actions in the lower half** of the screen, where thumbs reach.
- **Touch targets at least 44 by 44 CSS pixels**, with adequate spacing. Pad the hit area even when the visual is smaller.
- **No hover-dependent functionality.** Anything only reachable by hover does not exist on touch.
- **Correct keyboard per input.** `type="email"`, `inputmode="numeric"`, and so on.
- **Test at 320px wide.** Overflow and overlap at sizes nobody prompted for is a classic generated-code failure.
- **Respect safe areas** on notched devices.

---

## Consistency

Consistency is a UX property, not an aesthetic one: it is what lets someone learn the interface once instead of relearning it per screen.

- The same action has the same name everywhere.
- The same component behaves the same way everywhere.
- Destructive actions look destructive everywhere, and always sit apart from the action next to them.
- Feedback for the same kind of event appears in the same place.
- Keyboard shortcuts follow platform convention, and the platform is the user's, not yours.

---

## The audit questions

Ask these of each main surface. They find the structural problems that component-level review misses.

1. What is this screen for, in one sentence? If it takes two, it is doing two jobs.
2. What is the one action most visitors want here? Is it the most prominent thing on the screen?
3. How many steps from landing to done? Which of them could be removed?
4. What happens when the data is empty, slow, or failing? Are those states designed or default?
5. What happens if someone does the wrong thing? Can they get back?
6. What must the user remember that the interface could have shown them?
7. Does anything here exist because it was easy to build rather than because someone needs it?
