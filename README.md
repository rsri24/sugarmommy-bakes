# SugarMommy Bakes: order website and order management

A free website and order system for a home baker. Customers browse the menu and place orders. The baker manages everything in a Google Sheet and gets an email for each new order. Nothing here costs money to run (a custom web address is optional and is the only possible cost).

```
Customer's phone ──> Website (GitHub Pages, /docs) ──> Apps Script web app ──> Google Sheet
                                                              │                  (orders, menu,
                                                              ├─ emails baker      customers, costs)
                                                              ├─ emails customer
                                                              └─ daily list of customers to contact
```

## What it does

- **Website:** menu with photos, sizes, flavours and eggless choices; order form with date and slot rules; order confirmation with a WhatsApp backup button; order status lookup by order number and phone.
- **Orders:** website, WhatsApp and phone orders all land in one `Orders` tab with a status pipeline (New, Confirmed, Baking, Ready, Delivered, Cancelled). Confirming an order emails the customer.
- **Rules:** minimum notice per item, maximum orders per day, blocked dates. Prices are always taken from the Sheet, never from the browser.
- **Customers:** repository built from orders (phone number is the key), with order count, total spent, last order and notes.
- **Reminders:** each morning an email lists customers to contact (birthdays and anniversaries, last year's order date, or time since last order), each with a ready WhatsApp message to tap and send. Only for customers who ticked the reminder box.
- **Costs and profit:** ingredients, recipes, per-item cost and margin, expenses, and a monthly revenue and profit summary.
- **Photos:** a passcode-protected page uploads a menu photo to Google Drive and links it to the menu.

## Folders

| Folder | What is in it |
| --- | --- |
| `docs/` | The website (GitHub Pages publishes this folder). `config.js` holds the one setting to change. |
| `apps-script/` | `Code.gs`, the backend that runs inside the Google Sheet, and an optional `appsscript.json`. |
| `sheet-template/` | The Google Sheet template (`.xlsx`) and the Python script that builds it. |
| `guides/` | `SETUP.md` (start here), `DAILY-USE.md` for the baker, `DOMAIN.md` for a custom address. |
| `tests/` | Automated checks for the backend logic and the website. |

## Get started

Follow [`guides/SETUP.md`](guides/SETUP.md). In short: import the template into Google Sheets, paste in `Code.gs`, deploy it as a web app, paste its address into `docs/config.js`, and turn on GitHub Pages for the `/docs` folder.

With `config.js` empty, the website runs in **preview mode** with sample data, so you can look at it before connecting anything.

## Tests

```
python3 sheet-template/build_template.py        # rebuilds the Sheet template
cd tests
python3 export_template.py ../sheet-template/SugarMommy-Bakes-Order-Sheet.xlsx > template.json
node run-tests.js template.json                 # backend logic against a mock of Google's services
./serve_and_test_site.sh                        # website in a real browser (needs playwright and Chrome)
```

The backend tests run the real `Code.gs` against an in-memory copy of the template's tabs. They cover order validation, capacity and blocked dates, customer records, emails, hand-typed rows, delivery costing, reminders and rate limits.

## Known limits

- The script has not been run inside a live Google account. The tests use a mock of Google's services, so the Drive photo upload, the real triggers and Gmail sending are only checked when you do the test order in `guides/SETUP.md`, Part 3.
- Google Sheets is a small database. It is comfortable for thousands of orders, not hundreds of thousands.
- Free accounts can send about 100 emails a day, and Apps Script has other daily quotas.
- Automatic reading of WhatsApp messages, online payments and stock tracking are not included.
- The website address (the Apps Script web app URL) is public by design. It only returns the menu and availability, and accepts orders and passcode-checked uploads. Customer data is never returned except to someone who knows an order number and its phone number.

## Privacy

Orders and customer details live only in the baker's Google Sheet, never in this repository. Do not commit the Sheet or any export of it. Customers are asked for permission before they are included in reminders.
