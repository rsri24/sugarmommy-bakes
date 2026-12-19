# Setting up SugarMommy Bakes (about 30 minutes, one time)

You will connect three free things: a **Google Sheet** (your orders and menu), a small **script** inside it (sends emails and keeps records), and the **website** on GitHub. Do the steps in order. Do them signed in to the Google account the shop will use, because emails to customers are sent from that account.

## Part 1: Google Sheet and script (about 15 minutes)

1. Go to **sheets.google.com** and click **Blank spreadsheet**.
2. Click **File, Import, Upload** and choose `SugarMommy-Bakes-Order-Sheet.xlsx` (it is in the `sheet-template` folder). Choose **Replace spreadsheet**, then **Import data**. Name the Sheet "SugarMommy Bakes orders".
3. Open the **Settings** tab and fill in the cream cells:
   - **WhatsApp**: your number with country code and no spaces, for example `919876543210`
   - **BakerEmail**: where new-order emails should arrive
   - **UploadPasscode**: any passcode you like, for the photo upload page
4. Open the **Menu** tab and replace the sample rows with your own items. One row per size. Repeat the item name on every row. Leave Price empty for "price on request".
5. Click **Extensions, Apps Script**. A code editor opens.
   - Select everything in `Code.gs` and delete it.
   - Open `apps-script/Code.gs` from this project, copy all of it and paste it in.
   - Click the **Save** (disk) icon.
   - Click the **gear icon (Project Settings)** on the left and set **Time zone** to *(GMT+05:30) India Standard Time*.
6. Go back to your Sheet and **reload the page**. After a few seconds a new menu called **Bakery** appears.
7. Click **Bakery, 1. Finish setup**. Google asks for permission:
   - Click **Review permissions** and choose your account.
   - You may see "Google hasn't verified this app". This is normal, because you made the script yourself and it only lives in your account. Click **Advanced**, then **Go to (project name) (unsafe)**, then **Allow**.
   - Click **Bakery, 1. Finish setup** again. It switches on the edit watcher and the daily 8 am reminder check.
8. Go to **Extensions, Apps Script** again and click **Deploy, New deployment**.
   - Click the gear next to "Select type" and choose **Web app**.
   - Description: `Orders`. **Execute as: Me**. **Who has access: Anyone**.
   - Click **Deploy**, then **Copy** the **Web app URL**. It ends in `/exec`. Keep it handy.
9. Click **Bakery, Send me a test email**. Check your inbox (and spam).

## Part 2: The website on GitHub (about 10 minutes)

1. In this project open `docs/config.js` and paste the Web app URL between the quotes after `SCRIPT_URL:`. Save the change (commit it on GitHub).
2. On GitHub open the repository, then **Settings, Pages**.
   - **Source**: Deploy from a branch
   - **Branch**: `main`, **Folder**: `/docs`, then **Save**
3. Wait a minute or two and refresh. GitHub shows the address of your site at the top of the Pages settings, for example `https://yourname.github.io/sugarmommy-bakes/`.
4. Open the address. You should see your menu and **no yellow "Preview mode" banner**.

## Part 3: Test before you tell anyone

1. On the website, place an order as if you were a customer. Use your own phone number and email.
2. Check that: the order appears in the **Orders** tab, the **Customers** tab has a new row, you got a new-order email, and you got the customer email.
3. In the Orders tab change **Status** to **Confirmed**. The customer email should arrive within a minute.
4. Change Status to **Delivered**. The delivery date and the cost fill in by themselves.
5. Delete the test rows from the **Orders**, **Customers**, **Occasions** and **Reminders** tabs (select the row, right click, Delete row).
6. Open `your-site-address/admin.html`, enter your passcode, choose a menu item and upload a photo. Reload the website to see it.

## Part 4: Costs and profit (when you are ready)

1. **Ingredients** tab: list what you buy, the pack size and the price you paid.
2. **Recipes** tab: for each menu item and size, list the ingredients and how much of each goes in. Use the same units as in Ingredients.
3. **Menu** tab, column **OtherCost**: packaging, gas and delivery per item.
4. **ProductCosts** tab shows cost, profit and margin per item. **MonthlySummary** shows revenue, cost and profit per month.

## If you change the script later

Paste the new code into Apps Script and save. Then click **Deploy, Manage deployments**, the pencil icon, **Version: New version**, **Deploy**. The web address stays the same.

## If something does not work

| What you see | What to check |
| --- | --- |
| Yellow "Preview mode" banner | `docs/config.js` is still empty. Paste the Web app URL. |
| "We could not load the menu" | The URL in `config.js` is wrong, or the deployment's access is not set to **Anyone**. |
| Menu changes do not show | The website refreshes every minute. Reload after a minute. |
| No emails arrive | Run **Bakery, Send me a test email**. Check spam. Check BakerEmail in Settings. Free Google accounts can send about 100 emails a day. |
| "Photo upload is switched off" | Set **UploadPasscode** in Settings. |
| A date will not accept an order | It is blocked (BlockedDates tab), full (MaxOrdersPerDay), or too soon for the notice needed. |
| Status change does not send email | Run **Bakery, 1. Finish setup** once. The customer must have an email address. |

## Please keep in mind

- Do not rename tabs, or rename, move or delete column headings.
- Only share the Sheet with people you trust. It holds your customers' phone numbers and addresses.
- Free services can change their limits. Google's daily email limit is the one most likely to matter.
