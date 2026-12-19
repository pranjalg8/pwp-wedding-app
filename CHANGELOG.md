# What's new

Every version of the planner, newest first. This file is generated from `web/src/data/releases.json`; edit that file and run `npm run changelog`. The same list shows in the app under Activity, What's new.

## 1.48 - 2026-12-19: Start transport planning for any household

**Improved**

- Find any household on the transport board and enter its arrival and departure dates, check-in and checkout times, pickup and drop-off details in one place.

## 1.47 - 2026-12-19: Replies, rooms and transport

**Improved**

- Find and sort shared invitation replies, add planning notes, export them, and match a reply to a household to update its day-by-day attendance.
- Plan pickups and drop-offs with check-in and checkout times, drivers and shareable departure lists. The room board explains how to share a room between households.

## 1.46 - 2026-12-17: Reply by 5 January

**Improved**

- Invite and reminder texts and the printed QR cards now ask for a reply by Tuesday 5 Jan (it was Sunday 31 Jan), the same date the invite page shows. Once that day is over they stop naming a date.

## 1.45 - 2026-12-16: Safer invite links and sign-in

**Improved**

- New personal invite links are much harder to guess: a few letters of the name and 8 random letters and digits. Older links that ended in 3 or 5 digits get a new code when the couple runs the reissue step, and the family resends those few links.
- The reply form now limits wrong codes per visitor instead of per name, so a stranger can no longer lock a household out of its own link.
- The edit PIN locks for 15 minutes after 5 wrong tries.

**Fixed**

- The sign-in page only sends links to people who already have an account, so nobody new can sign themselves up.
- Backups are no longer uploaded to GitHub, where anyone could download them; they are made on the couple's own computer instead.
- The notifications function only accepts the real service-role key, not a token that just claims to be it.

## 1.44 - 2026-12-16: Tighter security on signed-in functions

**Fixed**

- Ask, document reading, the budget review and wishlist link-fill now answer only the app's own address. Fill from link also reads only https shop pages, refuses private or internal addresses at every redirect (at most three), and stops reading large or slow pages.

## 1.43 - 2026-12-15: Ask works with Gemini 3

**Fixed**

- Ask, the nightly budget review and document reading send Gemini 3's thinking setting, so a Gemini 3 model no longer refuses the request. The default model is now gemini-3.5-flash-lite.

## 1.42 - 2026-12-15: Reply-by date, Hinglish and printable invite cards

**New**

- Invite and reminder texts ask for a reply by Sunday 31 Jan. After that date the line drops out on its own.
- Hindi invite texts can be written in Roman letters (Hinglish): a switch appears in the send dialog when the household's language is Hindi. The wording is a draft until the family checks it.
- Guests, Invites: Print cards with QR opens a page of cards, one per household with only their days and a QR code to their own link, four to an A4 page.
- Each new RSVP reply queues an alert with the household, who replied and the counts per day. Nothing is emailed until notification sending is switched on.

## 1.41 - 2026-12-14: Payments made as a spreadsheet

**New**

- Budget, Month by month: two tabs, Still to pay and Paid. Paid lists the payments already made as a spreadsheet in the same style, newest month first, with a total row for each month and the total paid pinned at the bottom, plus how much of it is checked against a receipt.
- In edit mode, on Together, double-click a cell of a payment made to change it: date, who it was paid to, area, amount, Paridhi's share, proof, method, reference or what it was for. Your share follows the amount less hers.

**Improved**

- The Paid tab follows the Together, Pranjal and Paridhi views and the Everything, Wedding, Gold and Post-wedding toggles, so its total matches Paid in the summary.

## 1.40 - 2026-12-14: The budget as a spreadsheet

**New**

- In edit mode, on Together, double-click a cell to change it: due date, who it is paid to, area, quantity, rate, amount, Paridhi's share, estimate or note. An amount worked out as quantity × rate follows those cells, your share follows the amount less Paridhi's, and every total on the page adds up again straight away.

**Improved**

- Budget, Month by month: the payments still to make are now one spreadsheet, with a total row for each month showing what falls due and the funds left after it, and the totals pinned at the bottom. A switch shows quantity, unit, rate and the plus or minus behind each amount.
- Budget, By area: areas and the tree are now one spreadsheet. Each header adds up its areas and the total adds up the headers, with the contingency buffer listed apart. In edit mode an area's budget (Together) or your budget for a header (Pranjal) can be changed in the grid.

## 1.39 - 2026-12-11: Pickups, run sheets and food counts

**New**

- Wedding week, Transport: add how each household arrives (train, flight, bus or car, the number, the station and the time) and whether someone should collect them. Give each pickup a driver and a car, mark it picked up, and copy or print the day's driver list for WhatsApp. The list has names and numbers of people only, no phone numbers.
- Functions: a run sheet for each function, with the time of each step, where it happens and who looks after it. Tick the steps the photographer should cover, then copy or print the whole sheet or just the photographer's shot list.
- Guests: each household can now say what it eats (veg, Jain, no onion or garlic, non-veg or mixed) and how many of its people are kids. Day by day shows the confirmed people split by food, with kids, for the caterer, and the guest spreadsheet has both columns.

**Fixed**

- The transport board used to count a car for every household marked as unable to manage stairs. Cars now come only from households marked to be collected, and the stairs mark shows as a separate No stairs tag for the driver.

## 1.38 - 2026-12-11: Send the right card to each household

**New**

- The Send dialog has a Share card and message button. It picks the household's WhatsApp card (14–15 Feb, 15 Feb full day, or wedding only) in its language and shares it with the message. On a computer the card downloads and WhatsApp opens with the message, so you can attach it there.
- Each household now keeps its language (English or Hindi) and its photos (all, or the roka photo only). Their invite page follows both. Papa's households start in Hindi with the roka photo only.

**Improved**

- The language picked in the Send dialog is saved for that household instead of for the device.

## 1.37 - 2026-12-08: The invite greets each household

**Improved**

- A personal invite link now opens with a greeting for that household, such as Namaste Mohan Sharma ji for family and Dear Kabir for Pranjal's friends. It uses the first part of the household's name in Guests, the same as the WhatsApp note. A name written as a note, such as someone's brother, gets no greeting.

## 1.36 - 2026-12-05: Harder-to-guess invite codes

**Improved**

- New invite codes end in five digits instead of three, so there are far more codes for each name to guess from. Links already sent keep working. The reply form now also locks a name for an hour after too many wrong codes, and the invite functions only answer the invite site's own address.

## 1.35 - 2026-12-04: Paid quotes stop showing as unscheduled

**Fixed**

- Chosen, not scheduled yet on Budget no longer counts quotes that are already paid. Only the part of a chosen quote that is neither paid nor scheduled shows there.
- The 1.34 notes now show up in What's new.

## 1.34 - 2026-12-04: Totals that agree

**Fixed**

- Paid so far on Home and Areas now matches Budget. It comes from the payments ledger, and the next line is what is still to pay.
- Guests no longer calls a household waiting for a reply when its invite has not been sent. Those are counted as Invite to send, the same as on Invites.
- The budget by area table says Not set or ₹0 instead of showing dashes.

## 1.33 - 2026-12-03: Plainer lists and clearer text

**Improved**

- Guests and Invites are plain lists divided by lines, instead of a box around everything.
- The decorative lettering is kept for page titles and the countdown; other headings use the text font, on a cooler white page.
- Boxes you type in have a clearer edge, and the outline when moving with a keyboard is easier to see in the dark.
- Details read as plain words with commas, and a missing value says so instead of showing a dash.

## 1.32 - 2026-12-03: A new look

**Improved**

- The whole planner has a new look taken from the fort and bougainvillea painting, with one set of line icons in place of emoji, clearer text and calmer colours in light and dark.
- Home now has one What needs you list. Late work, open decisions and payments due soon appear once each, most urgent first, with a separate list for tidying up.
- The timeline is shorter to read, and task cards show status, owner and priority in one line.
- Areas opens with its totals; the countdown is on Home, where a row of fort battlements fills week by week.
- Papa's view has larger text and, on a phone, a tab bar along the bottom. Invites are grouped by what to do next: reminders due, then invites to send.
- Budget opens with what is left after paying everything and whether the funds cover it, then the review and each month. The side by side shares moved below the months.
- Guests opens with a short list of what needs you, and the household list shows answers as plain words.
- Shared links have larger text.
- Easier to use with a keyboard or screen reader: every control has a name, headings follow in order, there is a Skip to content button, and movement is reduced when the phone asks for it.

## 1.31 - 2026-12-02: Paridhi's share collected ad hoc

**Improved**

- When Paridhi's share of a payment has no dates, Pranjal's month-by-month plan now counts the whole bill as paid by him, with no date for it coming back. Payments made come off his funds in full. His budget totals still count only his own share.

## 1.30 - 2026-12-02: Papa's room plan

**New**

- Guests, Rooms has a new Papa's plan view: his room allocation of 24 Nov night by night, with the rooms his plan uses at Shri Kanth and Royal Pepper against the rooms booked, and which households are where on a night. It shows 4 rooms over at Shri Kanth on 13 Feb. It is for reading only and does not place anyone on the room board.

## 1.30 - 2026-12-02: Papa's room plan

**New**

- Guests, Rooms has a new Papa's plan view: his room allocation of 24 Nov night by night, with the rooms his plan uses at Shri Kanth and Royal Pepper against the rooms booked, and which households are where on a night. It shows 4 rooms over at Shri Kanth on 13 Feb. It is for reading only and does not place anyone on the room board.

## 1.29 - 2026-12-01: 13 Feb on chosen invites

**New**

- A guest function on a day that is not on the printed cards, such as the 13 Feb puja at Shri Kanth, now shows on the invite site only for the households you invite to that day (Guests, tick 13 Feb). Their personal link shows the day in the programme with its map link and asks whether they are coming. The public schedule and everyone else's links still show only 14 and 15 Feb.

## 1.27 - 2026-12-01: List view in My feed

**New**

- My feed has a List view next to Swipe: every open card on one screen, grouped by area and then by chat, with a search box and a To-dos / Everything filter. Tick a row to mark it done, or use its menu for Later, Focus time, Waiting or Drop. The app remembers which view you used last on each device.

## 1.26 - 2026-11-29: Exact map pins for venues

**Fixed**

- Pasting an exact Google Maps link for a stay site no longer fails. The check on map links was written in a way the database could not run, so every link was refused. Royal Pepper now has its exact pin, so the invite's map links open the Kathuwas resort rather than a list of places with the same name.

## 1.25 - 2026-11-25: No room question for wedding-only guests

**Improved**

- Wedding-only guests (15 Feb from the Baraat) are local and drive back, so their RSVP no longer asks about a room, and their personal link hides the Stay section and the room details. Whole-day 15 Feb guests are still asked about the night of 15 Feb, and two-day guests about 14 and 15 Feb.

## 1.24 - 2026-11-24: Invite codes from names

**New**

- New personal links get a code made from the guest's name and three digits, like ASHA472, so it is easy to say on a call or type from a card. The digits stop someone who only knows the name from opening that RSVP.
- Send invite: before making a link you can change the name part, for example to the nickname everyone uses. Make codes for everyone without a link uses names too. Links already sent keep their old codes and keep working.

## 1.23 - 2026-11-24: Three kinds of invite

**New**

- Invites now come in the three kinds of the printed cards: both days (14 and 15 Feb), 15 Feb whole day (Haldi onwards), and wedding only (15 Feb from the Baraat). In Set the answer, a 15 Feb invite has a Whole day / Wedding only switch; Change invites can set it for many households at once.
- Invites: each person's card shows how many of each card to print, households marked wedding only say so, and the WhatsApp invite for them says the wedding is from the Baraat in the evening.
- Invite site: a personal link shows only that household's card. 15 Feb guests see just that day; wedding-only guests see just the Baraat, Varmala and Mandap. The room question follows the card: both days can ask for the nights of 14 and 15 Feb, and anyone invited to 15 Feb only is asked about the night of 15 Feb, whoever handles them.

## 1.22 - 2026-11-24: Room question for friends

**New**

- The RSVP for your own guests (the households you handle) now asks plainly whether they need a room and for which nights, 14 and 15 Feb. Someone coming alone can say they are happy to share. Everyone else still sees the arriving and leaving dates.
- Guests, Replies: a Rooms for your friends card adds up the answers per night (households, people and about how many rooms, pairing up those happy to share), and each reply shows its room answer. Apply saves the nights as the household's stay dates, as before.

## 1.21 - 2026-11-24: Family accounts

**New**

- Family accounts for Papa and Puru: they sign in with an email link and see only Guests, opening on Invites, so they can send invites and record replies from their own phones. The budget, payments, tasks and everything else stay just yours, and the database enforces it.

**Improved**

- Payment, task and swipe reminders go only to the two of you, never to a family account.

## 1.20 - 2026-11-24: Invite tracker

**New**

- Guests, Invites: every household now has someone who handles it (Pranjal, Papa or Puru). Each person opens on their own households and sees how many they have sent, how many have replied, whose reminder is due, and how many people are coming each day.
- Send on WhatsApp: one tap opens WhatsApp with the invite or reminder already written (English or Hindi), with the household's personal RSVP link. You press send in WhatsApp; the app records who sent it and when, with Undo straight after.
- Mark sent: record an invite given by phone call, in person, on a printed card or another way, with the date and an optional note.
- A household shows a reminder as due a week after its invite if someone has still not replied. Save-the-dates already sent are in each household's history.

**Improved**

- Edit household: choose who handles it. New households go by their group: Friends-Anjul to Pranjal, Friends-Puru to Puru, everyone else to Papa.

## 1.19 - 2026-11-23: My feed

**New**

- My feed (for accounts that have it): a private, swipeable list of your own to-dos from WhatsApp, most urgent first. Swipe right for done, left for later, up for focus time, down for waiting on someone.

## 1.18 - 2026-11-21: Wedding week

**New**

- Wedding week (under Plan): Transport lists who arrives each day, who needs a lift and a rough vehicle count from the people per vehicle you set. Arrival days and travel notes come from invite replies you have applied.
- Check-in: pick a function and tick each household as it arrives, with the number of people. It keeps working with no signal: ticks are saved on the phone and sent when you are back online.
- Photos: paste the link of one shared Google Photos or Drive album and get a QR code to print or show at the venue.

## 1.17 - 2026-11-21: Payments due

**New**

- Home: a Payments due card lists pending payments that are late or due in the next two weeks, with the amount and how many days; tap one to open Budget.
- Reminders for payments: each morning a reminder is queued for both of you for any pending payment due within 3 days (once) or overdue (weekly). They are emailed only once email sending is switched on.

## 1.16 - 2026-11-21: Ask can propose

**New**

- Ask now knows the live planner (open tasks and due dates, payments still to make, RSVP counts per day, rooms) as well as the Knowledge pages, so you can ask what is due this week.
- Ask can propose a task, a payment or a note when you ask it to (for example: add a task, confirm the dhol wala by Friday). It only adds a suggestion; nothing changes until you accept it in Suggestions. Payments need the payee, amount and due date.

## 1.15 - 2026-11-21: One schedule

**New**

- Functions: each function can now have a start and end time and a venue (one of the hotels, or somewhere else such as the bride's home). The card shows the time once it is set.
- The invite site now takes its schedule from the planner: the name, part of the day, short line and dress code are edited under Functions, in a section called On the invite site. A time only reaches the invite once Show the time on the invite is switched on. Family-only functions never show there.
- Meals, 12 to 16 February: a new section under Functions lists every meal by day, with who it is for, where, people, rate per head and what it comes to. Each meal can point at its budget line, and a note appears when the meals and the line do not agree. It starts with the Shri Kanth meals from the budget.

## 1.14 - 2026-11-21: Quote reader

**New**

- Add a quote: on Budget (and in the Ask panel) photograph or upload a vendor quote or contract. Claude reads it and proposes payments, tasks and a note of the terms in Suggestions. Nothing is added until you accept; bank details are ignored and never saved, and each upload asks before it goes to Gemini. Payments with no due date in the document are left out until you add them.

**Improved**

- Suggestions now show proposed payments and tasks, with Edit and accept, and a link to the source file.

## 1.13 - 2026-11-20: A reviewer for the budget

**New**

- Budget review: a panel at the top of Budget checks the numbers every time the page loads and every night. It looks for sums that do not add up (quantity times rate), Paridhi's share that does not follow the amount or the split in the note, notes that state a different total, payments missing from or counted twice in the ledger, hotel nights that differ from the room plan, overdue or too-early due dates, headers over budget, rough figures not marked as estimates, GST not stated, and page totals that differ from the database.
- Each finding comes as a short question (written by the same Gemini set-up as the chatbot, once it is switched on). Fix opens the normal editor; It is right and Dismiss remember your answer; all three ask for the PIN. The reviewer never changes a figure itself.

## 1.12 - 2026-11-20: A guided tour and a timeline

**New**

- Guided tour: twelve short stops that open each page in the order work flows, from deciding in Tasks to paying in Budget and sharing a link. It is offered once on each device, and you can take it again from the menu or from Home.
- Timeline on Home: every dated task, payment and function up to the honeymoon, by month, with overdue items on top. Switch between Planning (tasks) and Executing (payments, functions, the trip), and tap any line to open it where it is handled. Payments due on the same day are grouped into one line.

## 1.12 - 2026-11-19: Gift wishlist

**New**

- Gift wishlist: collect what we need for the new home. Paste a link from Amazon, Flipkart or any shop and the name, picture and price are filled in where the shop allows it, or add a picture and a price range by hand.
- A page for friends (no login) that shows the list by room and budget. A friend taps "I'll gift this" and types their name so nobody buys the same thing; the page only says an item is taken, and you see who took what in the planner. It stays closed until you switch it on.

## 1.11 - 2026-11-18: Easier on the phone, faster everywhere

**New**

- Phone: a tab bar at the bottom for Home, Tasks, Guests and Budget, with More for everything else, and a lock button in the header to unlock editing.

**Improved**

- Add and edit buttons now show even when locked. Tapping one asks for the PIN, then carries on. The PIN box is ready to type in and checks itself after the fourth digit.
- Forms: Enter saves, they fill the screen on a phone with Save always in reach, a tap outside no longer throws away what you typed, and a short message confirms each save. Payments put the amount first, default to today, and offer UPI, bank transfer, card or cash.
- Deleting something asks in the app's own dialog instead of a browser pop-up.
- Share links: bigger plus and minus buttons for RSVP counts, a clear Saved message, and tap-to-call contacts.
- Pages show a placeholder while they load instead of an empty list, a Retry button if loading fails, and friendlier messages when there is nothing yet.
- A new look for sign-in, page titles and the countdown, and dark mode fixes.
- Faster: pages load on demand, live updates are batched, and the database answers common questions with less work.

**Fixed**

- After an update the app offers a Reload instead of showing a blank page, and live updates no longer get lost when you switch pages quickly.

## 1.10 - 2026-11-17: Ask panel, tidier

**Improved**

- Ask: starter questions that match the page you are on, page links under each answer that open that Knowledge page, Copy and Try AI again buttons, a New chat button, and Ctrl/Cmd+K to open it. On a phone it slides up from the bottom, and the chat is remembered until you close the tab.

## 1.9 - 2026-11-17: Ask the knowledge base

**New**

- Ask button on every page: type a question about the wedding and get a short answer from the Knowledge page, with the page named. Until AI answers are switched on it shows the matching lines instead.

## 1.8 - 2026-11-14: Guest contacts

**New**

- Guests: each household shows its saved phone numbers and emails under Contacts, with tap-to-call and tap-to-email. Search also finds a household by number, email or person.

## 1.7 - 2026-11-12: Knowledge base

**New**

- Knowledge page: a short reference for the wedding (dates, stay and food, money rules, the home move) with search, kept in step with the planner.

## 1.6 - 2026-10-09: Function decks, results and this log

**New**

- Swipe decks for every function: Haldi, wedding-day colours and outfits, mandap, entry and varmala decor, gifts, photography and video, and Sangeet dance.
- Functions, Results: for every function, where you both said yes, where you disagree and what is still waiting.
- Activity, What's new: this log of every version, with a badge when there is something you have not seen.

**Improved**

- The Swipe page uses a deck dropdown when there are many decks.

## 1.5 - 2026-10-09: Money, functions and installing

**New**

- Payments ledger on the Budget page: each payment with its receipt reference, a Receipt checked or Not verified badge, and a warning if the totals ever disagree with the planner.
- Functions page: Tilak, Mehndi, Sagai, Sangeet, Haldi and the wedding day, by date and half of the day, with theme and colours.
- Sangeet and Mehndi swipe decks (colours, combinations and outfit styles).
- Daily due-date reminders are queued for each person's items. Emails stay off until the email setup is finished.
- Install the planner on your phone from the browser (Add to Home Screen).
- Task-based planner: tasks with options and details, linked to the messages behind them.
- Guest page you can share through expiring links.

## 1.4 - 2026-10-08: Shared dates, owners and vendors

**New**

- Owners and due dates on items, with one shared list called Our due items.

**Improved**

- Shared dates and values live in one place, so every page and the chat reader see the same thing.
- Vendors are cards grouped by area, with call, email and a WhatsApp chat link.

## 1.3 - 2026-10-07: Checks and notifications groundwork

**New**

- Notification queue: finished swipe decks and weekly reminders are lined up for each person. Nothing is emailed yet.

**Improved**

- A grounding audit checks every amount against the chat messages it came from.

## 1.2 - 2026-10-05: Suggestions inbox

**New**

- Activity, Suggestions: chat messages and bill images become proposed changes, and nothing is applied until one of you accepts it.

## 1.1 - 2026-10-04: Swipe cards and honeymoon planning

**New**

- Swipe cards: yes or no on options, with real photos, facts and links, and a Results tab for where you agree.
- Honeymoon Getting there page with route options and timelines.

**Improved**

- The honeymoon page follows the route you chose and the 4 lakh budget.
- Every number shows where it came from and when.
- The activity log records who changed what and from which device, and save errors are visible.
- Database access is limited to the two signed-in accounts.

## 1.0 - 2026-10-03: First version

**New**

- A planner by area, with decisions, to-dos, vendors and budget lines.
- Countdown home page and a warm design that works on a phone.
- Budget page that adds up money across every area.
- Vendors page with contact details.
- Device nickname, so the activity log says which device made a change.
- Changes appear live for both of you.
