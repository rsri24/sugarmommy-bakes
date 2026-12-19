#!/usr/bin/env python3
"""
Builds SugarMommy-Bakes-Order-Sheet.xlsx, the Google Sheet template.

    python3 build_template.py              -> the clean template
    python3 build_template.py --demo out.xlsx   -> a copy filled with made-up orders (for testing only)

Column headings here must match HEADERS in apps-script/Code.gs.
"""
import sys, json, datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule

PINK = "F0287F"
PINK_LIGHT = "FDE3EF"
CREAM = "FFFBE0"
BROWN = "6B3E26"
GREY = "F2F2F2"

HEADERS = {
    "Orders": ["OrderID", "Placed", "Source", "Status", "Customer", "Phone", "Email", "Items", "ItemsJSON",
               "Total", "Advance", "Balance", "PaidInFull", "Fulfilment", "Address", "DeliveryDate", "TimeSlot",
               "Occasion", "OccasionDate", "MessageOnCake", "ReferenceLink", "Notes", "ReminderOK",
               "CostOfGoods", "DeliveredOn", "ConfirmedEmailSent"],
    "Customers": ["Phone", "Name", "Email", "Address", "Preferences", "ReminderOK", "LastContacted", "Notes",
                  "FirstOrder", "Orders", "TotalSpent", "LastOrder", "LastOrderItems"],
    "Menu": ["Item", "Category", "Description", "Size", "Price", "Flavours", "EggOption", "MinNoticeDays",
             "Image", "Available", "OtherCost"],
    "Occasions": ["Phone", "Name", "Occasion", "Date", "Notes"],
    "Reminders": ["Created", "DueDate", "Customer", "Phone", "Reason", "LastOrderItems", "Message",
                  "WhatsAppLink", "Status", "Key"],
    "BlockedDates": ["Date", "Reason"],
}

def col(sheet, name):
    return get_column_letter(HEADERS[sheet].index(name) + 1)

hdr_font = Font(bold=True, color="FFFFFF", name="Arial", size=11)
hdr_fill = PatternFill("solid", fgColor=PINK)
input_fill = PatternFill("solid", fgColor=CREAM)
calc_fill = PatternFill("solid", fgColor=GREY)
thin = Side(style="thin", color="E5C9D6")
border = Border(left=thin, right=thin, top=thin, bottom=thin)
base_font = Font(name="Arial", size=10)

def style_header(ws, ncols, row=1):
    for c in range(1, ncols + 1):
        cell = ws.cell(row=row, column=c)
        cell.font = hdr_font
        cell.fill = hdr_fill
        cell.alignment = Alignment(vertical="center", wrap_text=True)
    ws.row_dimensions[row].height = 28
    ws.freeze_panes = ws.cell(row=row + 1, column=1)

def widths(ws, mapping):
    for letter, w in mapping.items():
        ws.column_dimensions[letter].width = w

def text_format(ws, letter, first, last):
    for r in range(first, last + 1):
        ws[f"{letter}{r}"].number_format = "@"

def add_list(ws, rng, values, allow_blank=True):
    dv = DataValidation(type="list", formula1='"' + ",".join(values) + '"', allow_blank=allow_blank,
                        showErrorMessage=False)
    ws.add_data_validation(dv)
    dv.add(rng)

def build(demo=False):
    wb = Workbook()

    # ---------------------------------------------------------------- README
    ws = wb.active
    ws.title = "ReadMe"
    lines = [
        ("SugarMommy Bakes - order sheet", "title"),
        ("This Sheet is the control room for your orders, customers, menu and profit. Your website reads from it.", None),
        ("", None),
        ("Which tabs you use", "h"),
        ("Orders: every order. Website orders appear by themselves. Type phone and WhatsApp orders in a new row (fill Customer, Phone, Items, Total, DeliveryDate at least).", None),
        ("   Change Status as you go: New, Confirmed, Baking, Ready, Delivered, Cancelled. Setting Confirmed emails the customer. Setting Delivered saves the delivery date and the cost.", None),
        ("Menu: what customers see. One row per size. Repeat the Item name on every row. Category, Description, Flavours and Image only need to be on the first row of an item.", None),
        ("   Price left empty means 'price on request' (good for custom cakes). Available = No hides a row from the website.", None),
        ("   You can paste or import an Excel menu here (File > Import). Keep the same column headings.", None),
        ("Customers: filled in for you from orders. Add notes, preferences and allergies. ReminderOK must be Yes for reminders.", None),
        ("Occasions: birthdays and anniversaries to remind customers about every year. Also filled from the order form when the customer ticks the reminder box.", None),
        ("Reminders: the daily list of customers to contact, each with a message and a WhatsApp link ready to tap.", None),
        ("BlockedDates: days you are closed. Settings: your shop details and rules.", None),
        ("Ingredients, Recipes, ProductCosts, Expenses, MonthlySummary: costs and profit (see below).", None),
        ("", None),
        ("Costs and profit, in four steps", "h"),
        ("1. Ingredients: list each ingredient with the pack size and what you paid. The cost per unit is worked out.", None),
        ("2. Recipes: for each menu item and size, list the ingredients and how much of each goes in. Use the same units as in Ingredients.", None),
        ("3. Menu column OtherCost: packaging, gas, delivery per item. ProductCosts then shows cost, profit and margin per item.", None),
        ("4. Expenses: log other business costs (gas, rent share, marketing...). Do not log ingredients for items you sold: they are already counted through the recipes. Log wasted or trial ingredients under Wastage.", None),
        ("MonthlySummary then shows revenue, cost, expenses and net profit per month. Revenue counts an order in the month it was Delivered.", None),
        ("", None),
        ("Please do not", "h"),
        ("Rename tabs, or rename, move or delete column headings. The website and the script find things by name.", None),
        ("Share this Sheet with anyone you do not trust: it holds your customers' phone numbers and addresses.", None),
        ("", None),
        ("Colours: pink = headings (do not edit). Cream cells = yours to fill. Grey cells = worked out for you.", None),
    ]
    for i, (t, kind) in enumerate(lines, start=1):
        c = ws.cell(row=i, column=1, value=t)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        c.font = base_font
        if kind == "title":
            c.font = Font(name="Arial", size=16, bold=True, color=PINK)
        elif kind == "h":
            c.font = Font(name="Arial", size=11, bold=True, color=BROWN)
    ws.column_dimensions["A"].width = 130
    ws.sheet_view.showGridLines = False

    # ---------------------------------------------------------------- Settings
    ws = wb.create_sheet("Settings")
    ws.append(["Setting", "Value", "What it means"])
    settings = [
        ("ShopName", "SugarMommy Bakes", "Your shop name, shown on the website and in emails."),
        ("Tagline", "Homemade with love", "A short line under the name on the website."),
        ("WhatsApp", "", "Your WhatsApp number with country code, digits only. Example: 919876543210. REQUIRED."),
        ("BakerEmail", "", "Your email. New-order and reminder emails come here. REQUIRED."),
        ("Announcement", "", "Optional banner on the website, for example festival hours. Leave empty for none."),
        ("MinNoticeDays", 2, "Default notice needed before an order date. A Menu item can set its own."),
        ("MaxOrdersPerDay", 5, "Orders you can take for one date. A full date closes on the website. 0 = no limit."),
        ("TimeSlots", "10am - 1pm; 1pm - 4pm; 4pm - 7pm", "Pickup or delivery time slots, separated by semicolons."),
        ("UpiId", "", "Your UPI ID, shown to customers in the confirmed email. Optional."),
        ("PickupNote", "The pickup address is shared once your order is confirmed.", "Shown to customers who choose pickup."),
        ("DeliveryNote", "Delivery areas and charges are confirmed by the baker.", "Shown to customers who choose delivery."),
        ("OrderPrefix", "SM", "Letters at the start of order numbers, for example SM-0001."),
        ("DefaultCountryCode", "91", "Added to 10-digit phone numbers."),
        ("UploadPasscode", "", "A passcode of your choice for the photo upload page. Photo upload stays off until you set it."),
        ("ReminderLeadDays", 5, "How many days before an occasion you are reminded."),
        ("ReminderOnOccasions", "Yes", "Remind about birthdays and anniversaries in the Occasions tab."),
        ("ReminderOnAnniversary", "Yes", "Remind about the date of a customer's order from a year ago."),
        ("ReorderGapDays", 0, "Remind after this many days since a customer's last order. 0 = off."),
        ("ConsentText", "OK to send me occasional reminders and offers on WhatsApp", "The tick box wording on the order form."),
        ("ReminderTemplate",
         "Hi {name}! This is {shop}. {reason} Last time you enjoyed {items}. Would you like me to bake something for you again? Reply here and I will block your date.",
         "Your reminder message. You can use {name} {shop} {reason} {items} {date}. You can edit the message before sending."),
    ]
    for r in settings:
        ws.append(list(r))
    style_header(ws, 3)
    widths(ws, {"A": 24, "B": 60, "C": 90})
    for r in range(2, len(settings) + 2):
        ws[f"B{r}"].fill = input_fill
        ws[f"B{r}"].alignment = Alignment(wrap_text=True, vertical="top")
        ws[f"C{r}"].alignment = Alignment(wrap_text=True, vertical="top")
        for c in "ABC":
            ws[f"{c}{r}"].font = base_font
            ws[f"{c}{r}"].border = border
        ws[f"B{r}"].number_format = "@" if ws[f"A{r}"].value in ("WhatsApp", "DefaultCountryCode", "UploadPasscode") else "General"
    names = [s[0] for s in settings]
    for nm in ("ReminderOnOccasions", "ReminderOnAnniversary"):
        r = names.index(nm) + 2
        add_list(ws, f"B{r}", ["Yes", "No"])

    # ---------------------------------------------------------------- Menu
    ws = wb.create_sheet("Menu")
    ws.append(HEADERS["Menu"])
    sample = [
        ["Chocolate Truffle Cake", "Cakes", "SAMPLE: rich chocolate sponge with ganache. Replace with your own menu.",
         "500 g", 650, "Chocolate; Dark Chocolate", "Egg or eggless", 3, "", "Yes", 240],
        ["Chocolate Truffle Cake", "", "", "1 kg", 1200, "", "", "", "", "Yes", 430],
        ["Vanilla Cupcakes", "Cupcakes", "SAMPLE: soft vanilla cupcakes with buttercream.",
         "Box of 6", 420, "Vanilla; Strawberry", "Eggless only", 2, "", "Yes", 150],
        ["Vanilla Cupcakes", "", "", "Box of 12", 800, "", "", "", "", "Yes", 290],
        ["Custom Birthday Cake", "Custom", "SAMPLE: tell us the theme and we will send you a quote.",
         "To be quoted", "", "Chocolate; Vanilla; Butterscotch", "Egg or eggless", 5, "", "Yes", ""],
    ]
    for r in sample:
        ws.append(r)
    style_header(ws, len(HEADERS["Menu"]))
    widths(ws, {"A": 26, "B": 14, "C": 48, "D": 14, "E": 10, "F": 28, "G": 16, "H": 14, "I": 40, "J": 11, "K": 12})
    for r in range(2, 202):
        for c in range(1, 12):
            cell = ws.cell(row=r, column=c)
            cell.fill = input_fill
            cell.font = base_font
            cell.border = border
            cell.alignment = Alignment(wrap_text=True, vertical="top")
        ws[f"E{r}"].number_format = '"₹"#,##0'
        ws[f"K{r}"].number_format = '"₹"#,##0'
    add_list(ws, "G2:G201", ["Egg or eggless", "Eggless only", "Egg only"])
    add_list(ws, "J2:J201", ["Yes", "No"])

    # ---------------------------------------------------------------- Orders
    ws = wb.create_sheet("Orders")
    ws.append(HEADERS["Orders"])
    style_header(ws, len(HEADERS["Orders"]))
    wd = {"A": 11, "B": 17, "C": 10, "D": 12, "E": 20, "F": 15, "G": 24, "H": 44, "I": 14, "J": 11, "K": 11,
          "L": 11, "M": 11, "N": 11, "O": 30, "P": 17, "Q": 14, "R": 14, "S": 14, "T": 24, "U": 24, "V": 30,
          "W": 11, "X": 12, "Y": 14, "Z": 18}
    widths(ws, wd)
    for r in range(2, 2002):
        ws[f"F{r}"].number_format = "@"
        for h, fmt in (("Total", '"₹"#,##0'), ("Advance", '"₹"#,##0'), ("Balance", '"₹"#,##0'),
                       ("CostOfGoods", '"₹"#,##0'), ("Placed", "dd-mmm-yyyy hh:mm"),
                       ("DeliveryDate", "ddd dd-mmm-yyyy"), ("OccasionDate", "dd-mmm-yyyy"),
                       ("DeliveredOn", "dd-mmm-yyyy")):
            ws[f"{col('Orders', h)}{r}"].number_format = fmt
    ws.column_dimensions[col("Orders", "ItemsJSON")].hidden = True
    add_list(ws, f"{col('Orders','Status')}2:{col('Orders','Status')}2001",
             ["New", "Confirmed", "Baking", "Ready", "Delivered", "Cancelled"])
    add_list(ws, f"{col('Orders','PaidInFull')}2:{col('Orders','PaidInFull')}2001", ["Yes", "No"])
    add_list(ws, f"{col('Orders','Fulfilment')}2:{col('Orders','Fulfilment')}2001", ["Pickup", "Delivery"])
    add_list(ws, f"{col('Orders','Source')}2:{col('Orders','Source')}2001", ["Website", "WhatsApp", "Phone", "Walk-in"])
    add_list(ws, f"{col('Orders','ReminderOK')}2:{col('Orders','ReminderOK')}2001", ["Yes", "No"])
    sc = col("Orders", "Status")
    rng = f"{sc}2:{sc}2001"
    for val, fill in (("New", "FDE3EF"), ("Confirmed", "DDEBFA"), ("Baking", "FFF2B3"), ("Ready", "D5F0D2"),
                      ("Delivered", "E6E6E6"), ("Cancelled", "F8C9C9")):
        ws.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{val}"'],
                                                       fill=PatternFill("solid", bgColor=fill, fgColor=fill)))

    # ---------------------------------------------------------------- Customers
    ws = wb.create_sheet("Customers")
    ws.append(HEADERS["Customers"])
    style_header(ws, len(HEADERS["Customers"]))
    widths(ws, {"A": 15, "B": 22, "C": 26, "D": 32, "E": 30, "F": 11, "G": 14, "H": 30, "I": 13, "J": 9,
                "K": 12, "L": 13, "M": 36})
    text_format(ws, "A", 2, 2001)
    for r in range(2, 2002):
        ws[f"K{r}"].number_format = '"₹"#,##0'
        for c in "GIL":
            ws[f"{c}{r}"].number_format = "dd-mmm-yyyy"
    add_list(ws, "F2:F2001", ["Yes", "No"])

    # ---------------------------------------------------------------- Occasions
    ws = wb.create_sheet("Occasions")
    ws.append(HEADERS["Occasions"])
    style_header(ws, len(HEADERS["Occasions"]))
    widths(ws, {"A": 15, "B": 22, "C": 18, "D": 14, "E": 36})
    text_format(ws, "A", 2, 2001)
    for r in range(2, 2002):
        ws[f"D{r}"].number_format = "dd-mmm-yyyy"

    # ---------------------------------------------------------------- Reminders
    ws = wb.create_sheet("Reminders")
    ws.append(HEADERS["Reminders"])
    style_header(ws, len(HEADERS["Reminders"]))
    widths(ws, {"A": 13, "B": 13, "C": 20, "D": 15, "E": 44, "F": 34, "G": 70, "H": 40, "I": 13, "J": 30})
    add_list(ws, "I2:I2001", ["To contact", "Contacted", "Skip"])
    ws.column_dimensions["J"].hidden = True

    # ---------------------------------------------------------------- BlockedDates
    ws = wb.create_sheet("BlockedDates")
    ws.append(HEADERS["BlockedDates"])
    style_header(ws, 2)
    widths(ws, {"A": 16, "B": 40})
    for r in range(2, 302):
        ws[f"A{r}"].number_format = "ddd dd-mmm-yyyy"
        ws[f"A{r}"].fill = input_fill
        ws[f"B{r}"].fill = input_fill

    # ---------------------------------------------------------------- Ingredients
    ws = wb.create_sheet("Ingredients")
    ws.append(["Ingredient", "PackSize", "Unit", "PackPrice", "CostPerUnit"])
    ing = [
        ["Flour (maida)", 1000, "g", 48],
        ["Sugar", 1000, "g", 46],
        ["Butter", 500, "g", 290],
        ["Cocoa powder", 200, "g", 180],
        ["Eggs", 30, "piece", 210],
        ["Cooking cream", 1000, "ml", 260],
    ]
    for r in ing:
        ws.append(r)
    style_header(ws, 5)
    widths(ws, {"A": 26, "B": 11, "C": 9, "D": 12, "E": 14})
    for r in range(2, 302):
        ws[f"E{r}"] = f'=IF(OR(A{r}="",N(B{r})=0),"",D{r}/B{r})'
        ws[f"E{r}"].fill = calc_fill
        ws[f"E{r}"].number_format = '"₹"0.000'
        ws[f"D{r}"].number_format = '"₹"#,##0.00'
        for c in "ABCD":
            ws[f"{c}{r}"].fill = input_fill
            ws[f"{c}{r}"].font = base_font
        ws[f"E{r}"].font = base_font

    # ---------------------------------------------------------------- Recipes
    ws = wb.create_sheet("Recipes")
    ws.append(["Item", "Size", "Ingredient", "QuantityUsed", "Unit", "LineCost"])
    rec = [
        ["Chocolate Truffle Cake", "500 g", "Flour (maida)", 120],
        ["Chocolate Truffle Cake", "500 g", "Sugar", 120],
        ["Chocolate Truffle Cake", "500 g", "Butter", 100],
        ["Chocolate Truffle Cake", "500 g", "Cocoa powder", 40],
        ["Chocolate Truffle Cake", "500 g", "Eggs", 3],
        ["Chocolate Truffle Cake", "500 g", "Cooking cream", 150],
    ]
    for r in rec:
        ws.append(r)
    style_header(ws, 6)
    widths(ws, {"A": 26, "B": 14, "C": 26, "D": 14, "E": 9, "F": 12})
    for r in range(2, 502):
        ws[f"E{r}"] = f'=IF(C{r}="","",IFERROR(VLOOKUP(C{r},Ingredients!$A$2:$E$301,3,FALSE),""))'
        ws[f"F{r}"] = f'=IF(C{r}="","",N(D{r})*IFERROR(VLOOKUP(C{r},Ingredients!$A$2:$E$301,5,FALSE),0))'
        ws[f"E{r}"].fill = calc_fill
        ws[f"F{r}"].fill = calc_fill
        ws[f"F{r}"].number_format = '"₹"#,##0.00'
        for c in "ABCD":
            ws[f"{c}{r}"].fill = input_fill
            ws[f"{c}{r}"].font = base_font
    dv = DataValidation(type="list", formula1="=Ingredients!$A$2:$A$301", allow_blank=True, showErrorMessage=False)
    ws.add_data_validation(dv)
    dv.add("C2:C501")

    # ---------------------------------------------------------------- ProductCosts
    ws = wb.create_sheet("ProductCosts")
    ws.append(["Item", "Size", "SellingPrice", "IngredientCost", "OtherCost", "TotalCost", "Profit", "MarginPct"])
    style_header(ws, 8)
    widths(ws, {"A": 26, "B": 14, "C": 13, "D": 15, "E": 12, "F": 12, "G": 12, "H": 11})
    for r in range(2, 202):
        ws[f"A{r}"] = f'=IF(Menu!A{r}="","",Menu!A{r})'
        ws[f"B{r}"] = f'=IF(Menu!A{r}="","",Menu!D{r})'
        ws[f"C{r}"] = f'=IF(OR(Menu!A{r}="",Menu!E{r}=""),"",Menu!E{r})'
        ws[f"D{r}"] = f'=IF(A{r}="","",SUMIFS(Recipes!$F$2:$F$501,Recipes!$A$2:$A$501,A{r},Recipes!$B$2:$B$501,B{r}))'
        ws[f"E{r}"] = f'=IF(A{r}="","",N(Menu!K{r}))'
        ws[f"F{r}"] = f'=IF(A{r}="","",D{r}+E{r})'
        ws[f"G{r}"] = f'=IF(OR(A{r}="",C{r}=""),"",C{r}-F{r})'
        ws[f"H{r}"] = f'=IF(OR(A{r}="",C{r}="",N(C{r})=0),"",G{r}/C{r})'
        for c in "ABCDEFGH":
            ws[f"{c}{r}"].fill = calc_fill
            ws[f"{c}{r}"].font = base_font
        for c in "CDEFG":
            ws[f"{c}{r}"].number_format = '"₹"#,##0'
        ws[f"H{r}"].number_format = "0%"

    # ---------------------------------------------------------------- Expenses
    ws = wb.create_sheet("Expenses")
    ws.append(["Date", "Category", "Description", "Amount", "PaidVia"])
    style_header(ws, 5)
    widths(ws, {"A": 14, "B": 20, "C": 40, "D": 12, "E": 14})
    for r in range(2, 1002):
        ws[f"A{r}"].number_format = "dd-mmm-yyyy"
        ws[f"D{r}"].number_format = '"₹"#,##0'
        for c in "ABCDE":
            ws[f"{c}{r}"].fill = input_fill
            ws[f"{c}{r}"].font = base_font
    add_list(ws, "B2:B1001", ["Gas and electricity", "Rent share", "Equipment", "Delivery", "Marketing",
                              "Phone and internet", "Repairs", "Wastage", "Other"])
    add_list(ws, "E2:E1001", ["UPI", "Cash", "Card"])

    # ---------------------------------------------------------------- MonthlySummary
    ws = wb.create_sheet("MonthlySummary")
    ws.append(["Month", "OrdersDelivered", "Revenue", "CostOfGoods", "GrossProfit", "OtherExpenses",
               "NetProfit", "NetMarginPct", "BalanceStillDue"])
    style_header(ws, 9)
    widths(ws, {"A": 12, "B": 16, "C": 13, "D": 14, "E": 13, "F": 15, "G": 13, "H": 14, "I": 17})
    st, dv_, tot, bal, cog, dlv, dd = (col("Orders", n) for n in
                                       ("Status", "DeliveredOn", "Total", "Balance", "CostOfGoods", "DeliveredOn", "DeliveryDate"))
    O = lambda c: f"Orders!${c}$2:${c}$2001"
    first, n_months = 2, 24
    for i in range(n_months):
        r = first + i
        ws[f"A{r}"] = datetime.date(2026, 12, 1) if i == 0 else f"=EDATE(A{r-1},1)"
        ws[f"A{r}"].number_format = "mmm yyyy"
        crit = f'{O(st)},"Delivered",{O(dlv)},">="&A{r},{O(dlv)},"<"&EDATE(A{r},1)'
        ws[f"B{r}"] = f"=COUNTIFS({crit})"
        ws[f"C{r}"] = f"=SUMIFS({O(tot)},{crit})"
        ws[f"D{r}"] = f"=SUMIFS({O(cog)},{crit})"
        ws[f"E{r}"] = f"=C{r}-D{r}"
        ws[f"F{r}"] = f'=SUMIFS(Expenses!$D$2:$D$1001,Expenses!$A$2:$A$1001,">="&A{r},Expenses!$A$2:$A$1001,"<"&EDATE(A{r},1))'
        ws[f"G{r}"] = f"=E{r}-F{r}"
        ws[f"H{r}"] = f'=IF(C{r}=0,"",G{r}/C{r})'
        ws[f"I{r}"] = f'=SUMIFS({O(bal)},{O(st)},"<>Cancelled",{O(dd)},">="&A{r},{O(dd)},"<"&EDATE(A{r},1))'
        for c in "CDEFGI":
            ws[f"{c}{r}"].number_format = '"₹"#,##0'
        ws[f"H{r}"].number_format = "0%"
        for c in "ABCDEFGHI":
            ws[f"{c}{r}"].fill = calc_fill
            ws[f"{c}{r}"].font = base_font
    last = first + n_months - 1
    tr = last + 2
    ws[f"A{tr}"] = "Total"
    for c in "BCDEFG":
        ws[f"{c}{tr}"] = f"=SUM({c}{first}:{c}{last})"
    ws[f"H{tr}"] = f'=IF(C{tr}=0,"",G{tr}/C{tr})'
    ws[f"I{tr}"] = f"=SUM(I{first}:I{last})"
    for c in "ABCDEFGHI":
        ws[f"{c}{tr}"].font = Font(name="Arial", size=10, bold=True)
    for c in "CDEFGI":
        ws[f"{c}{tr}"].number_format = '"₹"#,##0'
    ws[f"H{tr}"].number_format = "0%"
    ws[f"A{tr+2}"] = ("Revenue counts an order in the month it was marked Delivered. Net profit = revenue - cost of goods - other expenses. "
                      "Months start at Dec 2026; change the first month in cell A2 to start elsewhere.")
    ws[f"A{tr+2}"].font = Font(name="Arial", size=9, italic=True, color="777777")

    if demo:
        fill_demo(wb)
    return wb

def fill_demo(wb):
    """Made-up rows used only to test the formulas."""
    o = wb["Orders"]
    H = HEADERS["Orders"]
    nxt = [2]
    def row(**kw):
        for i, h in enumerate(H, start=1):
            if h in kw:
                o.cell(row=nxt[0], column=i, value=kw[h])
        nxt[0] += 1
    d = datetime.datetime
    row(OrderID="SM-0001", Status="Delivered", Customer="Test One", Phone="919876543210", Total=1200, Advance=1200,
        Balance=0, PaidInFull="Yes", DeliveryDate=d(2026, 12, 20, 12), CostOfGoods=430, DeliveredOn=d(2026, 12, 20, 12))
    row(OrderID="SM-0002", Status="Delivered", Customer="Test Two", Phone="919876543211", Total=650, Advance=300,
        Balance=350, PaidInFull="No", DeliveryDate=d(2027, 1, 5, 12), CostOfGoods=240, DeliveredOn=d(2027, 1, 5, 12))
    row(OrderID="SM-0003", Status="Cancelled", Customer="Test Three", Phone="919876543212", Total=800, Advance=0,
        Balance=800, PaidInFull="No", DeliveryDate=d(2027, 1, 8, 12))
    row(OrderID="SM-0004", Status="Confirmed", Customer="Test Four", Phone="919876543213", Total=420, Advance=100,
        Balance=320, PaidInFull="No", DeliveryDate=d(2027, 1, 15, 12))
    e = wb["Expenses"]
    e["A2"], e["B2"], e["D2"] = d(2026, 12, 12), "Gas and electricity", 300
    e["A3"], e["B3"], e["D3"] = d(2027, 1, 3), "Marketing", 500

if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--headers":
        print(json.dumps(HEADERS))
        sys.exit(0)
    if args and args[0] == "--demo":
        wb = build(demo=True)
        wb.save(args[1])
    else:
        import os
        wb = build()
        out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "SugarMommy-Bakes-Order-Sheet.xlsx")
        wb.save(out)
        print("saved", out)
