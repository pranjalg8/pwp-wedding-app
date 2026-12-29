# Family experience from Phase 1.5 onward

Use this checklist for every new planner feature. Phases 1.5 through 4 are local pending review.

## Phase 2 decisions

- Home → Gaadi and guest search share the same travel information. A household can split into groups separately for arrival and departure. Active groups take priority in their direction. Cancelling the last group reveals the original household plan again. Use the named group and time when arranging a pickup. Driver phone fields stay out of printed and copied lists.
- Home → Khaana uses daily replies. Function numbers are estimates, never cumulative. Keep family-only and evening-only invitations separate from unrestricted invitations. Staff counts stay separate from guest counts.
- Staff and driver bookings are couple-only. Each selected meal on each selected day uses the same count and price. Use separate bookings for differing counts. Budget linking compares costs without changing the payment ledger.
- Migration 0086 creates an empty journeys table. Future rollout must install it before enabling the client. If journeys fail to load, show an error instead of showing outdated driver details.

## Phase 3 decisions

- Home → Kaam aur kapde shows the shared family list. Function cards open just that event’s tasks or outfits. Filter by person and progress, then mark items done, ready or pending. Filters survive reload and Back. Names are labels, not sign-in identities. Every family planner account can see and update every shared item. Only the couple can delete one.
- Existing private tasks and outfit options remain private. Do not automatically copy them into the shared list. Use the same separation for wedding-day responsibilities. Deleting a function keeps shared items and clears their event link.
- Home → Shagun is only for couple accounts with edit mode unlocked. Cash given and received are totaled separately for the matching entries. Physical gifts need no amount. Keep this register out of the payment ledger, family lists and check-in screens.
- Migrations 0087 and 0088 create empty tables. No tasks or gifts are seeded. Before release, repeat the permissions tests and ask a parent to open Sangeet, find their outfit and mark it ready using a test record.

## Phase 4 decisions

- Home → Kaun aa gaya? opens daily check-in for family and couple accounts. The same screen opens from a guest or a function. A household has one count for each date, shared by all functions on that date. Always verify the date and name before saving.
- Enter the total present so far, including earlier arrivals. For example, if two people are here and a third arrives, enter 3. Enter 0 to undo. Extra arrivals are shown separately and never reduce another household’s remaining count. Neither arrival nor correction changes an RSVP.
- The server records the latest editor and time. Previous entries may have no display name. Corrections check the previous revision. Review the latest count if another phone changed it.
- With an already loaded list and edits unlocked, a failed connection can leave a pending count. Reopen the same account on that device to review and retry it. Pending counts stay out of the confirmed total. Older unassigned entries require manual comparison and are never sent automatically.
- Migration 0089 replaces direct check-in writes with a checked save operation. Plan a coordinated update before rollout, since older clients cannot write after the migration. Review unsent work on each device and refresh open clients. Do not run a migration as part of a UI review.

## Keep the main tasks easy to find

- Product review starts with a question a parent would ask. Give it a visible starting point and a clear answer. Search should find the answer even when someone only knows part of a name or phone number.
- Keep Transport and Rooms first on Home. Preserve the bottom bar order in both roles. Put occasional tools in Menu and link related actions from the relevant guest, ride or room. Avoid another level of tabs.
- Use the shared language and reading settings. Write short English, conversational Hinglish and Hindi for headings, buttons, accessible names, errors, empty states and confirmations. Keep names, user notes and invite content unchanged.
- Show the date, person and status together. Distinguish unassigned, unknown, loading and failed requests. Don't show a successful save until confirmed. Preserve filters on Back.
- Make information easy to look up before asking for an edit PIN. Check permissions on the server. Keep financial details and private notes out of family responses. Add positive and negative permission tests for each role.

## Apply this to upcoming work

| Candidate phase | Parent's question | Where the answer belongs |
| --- | --- | --- |
| 2 · Travel and stay | Kal station pe kaun lene aayega? | Gaadi and guest search show each journey separately with time, driver and contact. Connect to Kamre by night. |
| 2 · Meal planning | Kal lunch mein kitne log hain? | Function details show confirmed and uncertain counts separately. Keep costs in couple planning. |
| 3 · Responsibilities and outfits | Sangeet ke liye mujhe kya karna hai? | Link an assigned task to the function and person's list. Keep shagun amounts private. |
| 4 · Wedding day | Kaun pahunch gaya? | Reuse guest search for check-in. Show who updated it and when, with correction and duplicate protection. |

## Before merging

1. Run the web tests including FamilyExperience, lint and build. Test access changes in a disposable local database using fictional records.
2. Check both roles at 320 and 390 pixels and desktop. Start in English, switch to Hinglish, enlarge text, reload, then check Hindi. Verify readable wrapping, 44px touch targets, visible focus, contrast and no controls behind the bottom bar. Test keyboard, screen reader and 200% text.
3. Find a driver from Home, find a guest by phone, check a room by hotel and night, then return without losing the filter. Check a denied edit and an allowed save after reload. Repeat for the new feature. Record which checks used emulation.
4. Before release, ask a parent to find tomorrow's pickup and tonight's room on their own phone without instructions. Record the first tap and any words or steps that needed help. Resolve navigation blockers before adding shortcuts.
