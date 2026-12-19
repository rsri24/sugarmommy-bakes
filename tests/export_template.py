#!/usr/bin/env python3
"""Exports the template's tab headings and starting rows as JSON, for the Apps Script tests."""
import json, sys
from openpyxl import load_workbook
wb = load_workbook(sys.argv[1])
out = {}
for ws in wb:
    rows = []
    for r in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 60), values_only=True):
        rows.append(["" if v is None else v for v in r])
    while rows and all(str(c) == "" for c in rows[-1]):
        rows.pop()
    out[ws.title] = rows
print(json.dumps(out, default=str))
