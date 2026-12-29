# Family experience from Phase 1.5 onward

Use this checklist for every new planner feature. Phase 1.5 is local pending review. The later examples below describe design intent, not shipped features.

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
