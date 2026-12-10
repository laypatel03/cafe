# Healthy Hunger – where we are

Everything needed to take and bill orders is built and tested on a test computer. Next we get it ready to go live: packaging, backups, a security check and automatic tests – then the real web address.

<!-- The status board (scripts/status-board.mjs) shows this file. Keep it in everyday words, for the owner and staff. -->

## How an order works
1. **Scan** – the guest scans the café QR (one code for every table, the counter and the door).
2. **Pick** – they choose dishes and add-ons. Dine-in is already selected; takeaway is one tap.
3. **Order** – they add their name and mobile number and tap Place order.
4. **Accept** – staff hear a chime, check the order and accept it.
5. **Kitchen** – staff send it to the kitchen.
6. **Serve** – dine-in is served at the table; takeaway is marked ready, then picked up.
7. **Pay** – the bill is made at the counter and paid by cash, UPI or card.

## What works today
### Guests
- Open the menu on their phone from the QR – it loads in under 2 seconds on 4G. It has the café's real menu: salads and bowls, chaat, toasts, oats, smoothies, tea and coffee.
- Browse by category, search, and filter by 15 g+ protein, under 300 kcal or Bestseller. Every dish shows the veg mark, protein, calories and price.
- Guests can order on the QR menu only during the opening hours set in Settings. Change the hours and the menu follows straight away – a menu already open on a guest's phone opens and closes on time by itself. Settings shows whether guests can order right now, and won't save hours it can't understand. Counter orders work any time.
- The website is honest about the numbers: it says protein and calories are our own estimates worked out from the ingredients – not lab-tested or checked by a nutritionist – and asks guests with allergies or special diets to talk to staff. It also says the photos are for reference only and the dish may look a little different. It makes no health or "certified" claims.
- Pick dishes and add-ons, then order with their name and number. Their phone remembers the details for next time.
- Add an optional note for the kitchen and choose whether to receive offers.
- Follow their order live: Waiting for staff → Accepted → In the kitchen → Served or Ready to collect → Paid.
- The home page shows the café, Today's pick, bestsellers, how to visit, and a privacy note. Once set up, it also shows your Google star rating under the "Explore Menu" button, and the 4 and 5 star reviews among the 5 Google sends (Google picks which), refreshed every 3 hours. Dishes from your menu that guests mention are highlighted, and guests can tap a dish to see only the reviews that mention it, with buttons to read all reviews or write one.
- A Blog with 5 short articles on vegetarian protein, sprouts, oats and how to read the menu, each with a photo and the dishes to try (protein and calories, no prices). The latest three show on the home page. New articles are added by the developer for now. The blog stays hidden from guests until the owner turns on Settings → Editing → "Show the blog" (staff who are logged in can preview it). "Guests can make lists" is in the same place now.

### Staff
- New orders appear instantly with a chime – the sound is on by default (tap the page once after opening it, as browsers ask); staff can turn it off on that device. Accept them, change items, or cancel with a reason.
- Take an order at the counter for a walk-in guest, using the same menu guests see on their phones – name needed, phone optional.
- Returning guests don't have to give their details again: type their mobile number first and their name fills in by itself, with how many times they've visited.
- Move orders along: send to the kitchen, then Served (dine-in) or Ready to collect and Picked up (takeaway).
- See what guests are choosing before they order.
- Make the bill – one bill for a guest's whole visit, even across several orders. Mark it paid by cash, UPI or card, and print a receipt.
- Void a bill made by mistake, with a reason. Bill numbers never skip.
- Find any order or bill by number, phone, name or date, and reprint it.
- "Pay later" bills show on the live orders page only on the day they were marked. After that, find them in Order history (filter: pay later) and record the payment there.
- Order history shows a reminder at the top when orders from earlier days still need payment – how many and the total – with a button to list them.
- In Order history, filter by payment: payment pending (across all days), payment pending from earlier days only, pay later, paid, or paid by cash, Google Pay, credit or debit card. The owner can change how a paid bill was paid, or set it back to payment pending if the guest didn't actually pay.
- Long lists (Order history, Customers, the Money book) are split into numbered pages. In Order history and Customers you can choose to show 10, 25 or 50 at a time.
- Undo a mistake on the live orders page: each order shows "Undo" for its last step (accepted, sent to the kitchen, served, ready, picked up or cancelled), and you can keep undoing one step at a time. Payments can't be undone here – void the bill, or the owner changes it in Order history.
- Mark a dish sold out in one tap.
- Cash counter: enter the cash in the drawer each morning (or it carries over from last night), and count it at closing. The app shows what should be there and whether it's short or extra.
- Record expenses – vegetables, groceries, gas, salaries and so on – and how they were paid. Cash paid from the drawer is taken off the cash counter automatically.
- A clear warning shows if the internet drops, and the screen catches up when it's back.

- Pay later on the live board: one card per guest with all their unpaid pay-later bills (today's, plus any from earlier days). Tick the ones they're paying now and tap how they paid – done in one go.
### Owner
- Edit the menu: categories, dishes, prices, photos, add-ons, and hide or show items. Drag dishes by the grip (⋮⋮) to change their order within a category – the QR menu follows at once.
- Add an "Other item" to an order – anything that isn't on the menu, with its own name and price. A minus price takes money off, so it works as a discount (the total never goes below ₹0). Owner only: on the live orders page (Edit items) and in Order history. Staff see these lines but can't change them. They don't count as dishes in reports or favourites.
- Customers: search the list and open a profile with visits, spending, favourite dishes and staff notes.
- See who still owes money: the Customers page shows the total still to pay at the top, highlights every customer who owes (with how much), and can list only them. A customer's page shows what they owe, with a button to their unpaid orders. Orders from earlier days that weren't paid and "pay later" bills count; today's orders still being served don't.
- Start a new order straight from a customer's page – their name and number are already filled in.
- At the counter, start typing a guest's number or name and pick them from a list of saved customers – no need to type the whole number. Only owner logins see this list (it shows full numbers); guests never see it.
- Stop offers for a guest, delete a guest's data when they ask, and download the customer list for Excel.
- Reports: sales by hour, day and month, dine-in vs takeaway, top dishes, how many guests are regulars, expenses by category, and sales minus expenses. Meal pass money now counts in sales too (on the day the pass was sold, refunds taken off), with its own "Meal passes" tile.
- See every expense for any period, and change or delete one. See past days at the cash counter and reopen today if a count was wrong.
- Print the café QR cards.
- Settings: café details and hours, FSSAI licence number (shown in the website footer once added), Google Analytics ID (counts visits to the public pages, not the staff screens; the privacy note mentions it once it's on), Google Place ID for the reviews, Today's pick, switch ordering on or off, and staff logins (add, new password, switch off, or delete a login for good – past orders and bills stay, just without the name).
- Meal passes: make pass types in Meal passes (e.g. "Bowl + smoothie": 26 bowls and 26 smoothies for 30 days, bowls up to ₹199) and sell one from a customer's page – the money shows in that day's sales. When a pass holder's order is billed, staff tap "Use meal pass": the covered dishes come off the bill (a dearer dish just costs the difference) and the meals left go down. A plan can have any meal types you name – e.g. bowls, smoothies and toasts – each with its own number of meals, categories (tick several) and price limit; tap "Add meal type" for another. If a guest wants something from another category, staff can count it as a meal ("Swap") when it costs no more than the plan's limit; the owner can swap any dish and the guest pays the difference. Unused meals lapse after the pass ends. Meal passes shows running passes, meals you still owe guests, and passes sold this month. Refunds work only while Settings → Editing → "Refund meal passes" is on.
- Paid extra or paid less: when a guest pays more or less than the bill, staff type what they received before tapping how they paid. The difference is kept on the guest's page under "Balance" (credit in green, or what they owe). On their next visit, the bill card shows it and staff tap "Use credit" or "Add owed". You can also add money by hand on the customer page – an advance, a short payment, money paid back, or extra you returned. The money book and cash drawer count only what was actually received – if a guest paid less, the rest is added on the day they pay it. (The guest needs their phone number on the order.)
- Today's offer: in the dashboard, pick a dish, type a lower price and the days it runs. The home page then shows a bright "Today's offer" section under the top banner, and the QR menu shows it at the top – with the new price and the old price crossed out. Guests and the counter are charged the offer price on those days. When there's no offer, nothing extra shows. The owner and developer logins can do this.
- WhatsApp (built, not switched on yet – waiting for the café's WhatsApp Business setup with Meta): every bill goes to the guest as a PDF on WhatsApp as soon as it's paid or put on pay later. Guests who still owe money get a reminder every week (or every month – your choice in Settings → WhatsApp, with the day, time and a minimum amount) with a PDF listing what's unpaid. On a customer's page you can pause their reminders or send one now. A guest who replies STOP gets nothing more. The WhatsApp page shows every message sent, whether it arrived and was read, and lets you retry one that failed. Until it's switched on, the "WhatsApp bill" button opens WhatsApp on the counter phone with the message filled in.
- Reminders now include paying less (5 Nov): the WhatsApp due reminder asks for unpaid bills and money owed from paying less together, and its PDF lists each bill paid short with what's left.
- WhatsApp on Live orders (5 Nov): every paid order and pay-later bill on Live orders shows whether its WhatsApp went – sent, delivered, read or failed (with the reason) – or why it didn't (no phone, the guest said STOP, bills switched off…). It updates by itself.
- WhatsApp only from Live orders (5 Nov): bills and "payment received" messages go by themselves only when you take payment on Live orders. Payments recorded in Order history, Bills or a customer's page send nothing – press **WhatsApp** on the bill to send it if the guest wants it.
- Take payment (5 Nov): on a customer's page, type what they paid towards what they owe – it goes on their oldest bills first, paying each one in full and the last one in part (the rest stays owed). You see which bills it covers before you press the button.
- Balance fixes (5 Nov): a balance entry added by hand by mistake can be deleted – it stays in the list in red and stops counting. "Still to pay" on a customer's page now lists each unpaid bill with a **Record payment** button; the balance form no longer lets you "pay back" an unpaid bill by mistake.
- WhatsApp messages (5 Nov): Settings → WhatsApp → **Messages** – change what each WhatsApp message says. Meta approves every change first (usually minutes) and allows one change a day; guests get the old wording until then.
- Bills page (4 Nov): **Bills** in the side menu lists every bill – paid, part paid, pay later, not paid or void – with filters, totals billed vs received, reprint and record payment.
- Sorting (4 Nov): Customers, Expenses, Order history and Meal passes have **Sort** buttons above the list – e.g. customers who owe most, biggest expenses first, passes ending soonest.
- WhatsApp bills per guest (4 Nov): on a customer's page, the WhatsApp card has a **Bills** switch – turn it off and that guest gets no bills on WhatsApp (reminders have their own switch).
- WhatsApp welcome (4 Nov, waiting for Meta to approve the message): a guest's first visit gets a thank-you on WhatsApp an hour after their bill, with your Google review link. Each guest gets it once; guests from before never get it. Switch it off in Settings → WhatsApp → First-time guests.
- A "Developer" login for whoever looks after the website: they can change the menu, today's offer, café details, website settings and QR code, but can't see orders, order history, bills, cash, expenses, the money book, customers or reports. Create one in Settings → Staff logins.
- New orders can't be missed (24 Nov): Live orders rings a new, louder sound every few seconds and shows a popup with **Accept** / **Decline** until every new guest order is handled; the browser tab flashes too. The current time is shown at the top of Live orders.
- Meal pass statement on WhatsApp (11 Dec, owner only): each pass on Meal passes and on the customer's page has a **Send on WhatsApp** button. After you confirm, the guest gets a short message – meals used, meals left and the last day – plus a PDF listing every meal they've had (date, order number, dish). Cancelled or deleted orders don't count. It only goes when you press the button. What else changed: under the button you see when it was last sent and whether it was read; the WhatsApp page has a new **Meal passes** filter (with Retry and Send as SMS if one fails); Settings → WhatsApp → Messages lists the new message. Guests with no phone number or who replied STOP show a note instead of the button; refunded passes have none. Until Meta approves the message, the button opens WhatsApp on your phone with the text ready and downloads the PDF to attach.
- WhatsApp number fixed and meal pass messages sent to Meta (11 Dec): the app was pointing at the wrong WhatsApp number and account, so no WhatsApp message (bills, reminders, meal passes) could have gone out. It now uses the café's number, +91 90819 86882. Three new messages are waiting for Meta's approval: the meal pass update (used now), and "your pass has started" and "your pass has ended" (to be switched on later).
- Thank-you SMS for first-time guests (8 Dec): on Live orders, a first-time guest's paid order shows "First visit" and a **Thank-you SMS** button. Tap it on the counter phone: the messages app opens with the guest's number and a thank-you with your Google review link – press Send. Free (it uses the phone's own SMS). Needs the Google Place ID in Settings.
- Backups by email (1 Dec): the nightly backup email on the 2nd of each month also has the database file attached (no photos) – keep that email private, it holds guests' names and numbers. If the file is ever too big for email, the email says so and the copy stays on the server.
- Prices on meal pass orders (24 Nov): in Order history you can now change dish prices on an order that used a meal pass – the pass discount follows the new price (up to the pass limit).
- Choose who gets the new-order alert (24 Nov): Settings → Staff logins has a **New-order alert** switch for each login. Logins with it off see new orders on Live orders as usual, but their screens don't ring or pop up.
- Balances follow price changes (24 Nov): if a guest paid less or more than the bill, and you later change a price on that order in Order history (or delete the order), what they owe or have as credit is worked out again from the new total.
