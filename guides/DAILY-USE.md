# Using the system every day

## When a website order arrives
You get an email with everything about the order and a button to message the customer on WhatsApp. The order is already in the **Orders** tab with Status **New**.

1. Check the details, and message the customer if anything needs a quote or a question.
2. Set **Status** to **Confirmed**. If the customer gave an email, they get a confirmation email. Fill **Advance** if they paid something.
3. Move the status along as you go: **Baking**, **Ready**, then **Delivered**. When you set Delivered, the delivery date and the cost of that order are saved for your profit figures.
4. Set **Cancelled** for orders that fall through. They drop out of the counts and the money totals.

## When an order comes by phone or WhatsApp
Type a new row at the bottom of **Orders**. Fill at least **Customer**, **Phone**, **Items**, **Total** and **DeliveryDate**. The order number, status and balance fill in by themselves, and the customer is added to **Customers**. Tick **ReminderOK = Yes** only if the customer agreed to reminders.

To record a payment, type the amount in **Advance**. Set **PaidInFull** to **Yes** once everything is paid. **Balance** then shows what is still due.

## Your menu
Edit the **Menu** tab. Set **Available** to **No** when something is sold out. Changes reach the website within a minute.

To add a photo, open `your-site-address/admin.html`, enter your passcode, pick the item and the photo.

## Days off and busy days
Add closed days in **BlockedDates**. **MaxOrdersPerDay** in **Settings** closes a date on the website automatically when it is full. Use **Announcement** in Settings for a banner such as "Closed 24 to 26 Dec".

## Reminders to customers
Every morning at about 8 am you get an email: "N customers to contact". Each one has a message ready and a link that opens WhatsApp with the message filled in. Read it, change it if you like, and press send yourself. Then set the row's **Status** in the **Reminders** tab to **Contacted**.

You only get reminders for customers whose **ReminderOK** is **Yes**. In **Settings** you choose what triggers a reminder:

- **ReminderLeadDays**: how many days ahead (5 by default)
- **ReminderOnOccasions**: birthdays and anniversaries saved in the **Occasions** tab
- **ReminderOnAnniversary**: the date of a customer's order from a year ago
- **ReorderGapDays**: remind after this many days without an order (0 means off)

You can also run it any time with **Bakery, Run reminders now**.

## Month end
Open **MonthlySummary** for revenue, cost of goods, other expenses and net profit. Add your business costs to **Expenses** through the month (gas, rent share, marketing, wastage). Do not add ingredients for items you sold, because the recipes already count them.

## Look after your data
- Do not rename tabs or column headings.
- Share the Sheet only with people you trust.
- Download a copy now and then: **File, Download, Microsoft Excel**.
