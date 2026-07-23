import sys
sys.stdout.reconfigure(encoding='utf-8')

import docx
import openpyxl

WORD_PATH = 'TESTING_DOCUMENT.docx'     # Update path to your local testing document
EXCEL_PATH = 'voice_testing_cases.xlsx' # Update path to your local Excel file
SHEET_NAME = 'Test Cases'

def get_cell_text(table, row_idx, col_idx):
    """Safely get text from a table cell."""
    try:
        return table.rows[row_idx].cells[col_idx].text.strip()
    except (IndexError, AttributeError):
        return ''

def parse_test_table(table):
    """Parse a 9-row x 2-col test case table into a dict."""
    return {
        'test_id':       get_cell_text(table, 0, 1),
        'category':      get_cell_text(table, 1, 1),
        'versions':      get_cell_text(table, 2, 1),
        'description':   get_cell_text(table, 3, 1),
        'preconditions': get_cell_text(table, 4, 1),
        'test_input':    get_cell_text(table, 5, 1),
        'expected':      get_cell_text(table, 6, 1),
        'actual':        get_cell_text(table, 7, 1),
        'pass_fail':     get_cell_text(table, 8, 1),
    }

def is_test_045_or_higher(test_id):
    """Return True if the test ID is TEST-045 or higher."""
    if not test_id.startswith('TEST-'):
        return False
    try:
        num = int(test_id.replace('TEST-', '').strip())
        return num >= 45
    except ValueError:
        return False

def build_test_scenario(category, versions):
    """Combine category and versions into a Test Scenario string."""
    if versions:
        return f'{category} ({versions})'
    return category

# ── Read Word document ────────────────────────────────────────────────────────
print(f'Opening Word document: {WORD_PATH}')
doc = docx.Document(WORD_PATH)
print(f'Total tables in document: {len(doc.tables)}')

extracted = []
skipped = 0

for i, table in enumerate(doc.tables):
    if len(table.rows) < 9 or len(table.rows[0].cells) < 2:
        continue  # Not a test-case table

    test_id = get_cell_text(table, 0, 1)
    label   = get_cell_text(table, 0, 0)

    if label != 'Test ID':
        continue  # Not a test-case table

    if not is_test_045_or_higher(test_id):
        skipped += 1
        continue

    data = parse_test_table(table)
    extracted.append(data)

print(f'Skipped (TEST-001 to TEST-044 or non-test tables): {skipped}')
print(f'Extracted test cases (TEST-045+): {len(extracted)}')
if extracted:
    print(f'First: {extracted[0]["test_id"]}  |  Last: {extracted[-1]["test_id"]}')

# ── Write to Excel ────────────────────────────────────────────────────────────
print(f'\nOpening Excel file: {EXCEL_PATH}')
wb = openpyxl.load_workbook(EXCEL_PATH)
ws = wb[SHEET_NAME]

# Find the next empty row (after any existing data rows)
next_row = ws.max_row + 1
# Guard against trailing empty rows already counted in max_row
while next_row > 2:
    row_vals = [ws.cell(row=next_row - 1, column=c).value for c in range(1, 11)]
    if any(v is not None for v in row_vals):
        break
    next_row -= 1

print(f'Appending data starting at row {next_row}')

rows_added = 0
for data in extracted:
    test_scenario = build_test_scenario(data['category'], data['versions'])

    ws.cell(row=next_row, column=1).value  = data['test_id']        # A: Test ID
    ws.cell(row=next_row, column=2).value  = test_scenario           # B: Test Scenario
    ws.cell(row=next_row, column=3).value  = data['description']     # C: Test Cases
    ws.cell(row=next_row, column=4).value  = data['preconditions']   # D: Preconditions
    ws.cell(row=next_row, column=5).value  = None                    # E: Test Steps (empty)
    ws.cell(row=next_row, column=6).value  = data['test_input']      # F: Test Data
    ws.cell(row=next_row, column=7).value  = data['expected']        # G: Expected Result
    ws.cell(row=next_row, column=8).value  = data['actual']          # H: Actual Result
    ws.cell(row=next_row, column=9).value  = data['pass_fail']       # I: Status
    ws.cell(row=next_row, column=10).value = None                    # J: Remarks (empty)

    next_row += 1
    rows_added += 1

wb.save(EXCEL_PATH)
print(f'\nSaved Excel file.')
print(f'Rows added: {rows_added}')
if extracted:
    print(f'First Test ID added: {extracted[0]["test_id"]}')
    print(f'Last Test ID added:  {extracted[-1]["test_id"]}')
