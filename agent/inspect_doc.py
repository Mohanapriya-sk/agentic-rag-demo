from docx import Document

doc = Document("TESTING_DOCUMENT.docx")  # Update this path to point to your local testing document

tables = doc.tables

print(f"Total tables in document: {len(tables)}\n")

def get_cell_text(cell):
    return cell.text.strip()

def find_test_table(test_id):
    """Find the table that contains the given test ID."""
    for i, table in enumerate(tables):
        for row in table.rows:
            for cell in row.cells:
                if test_id in cell.text:
                    return i, table
    return None, None

# ─────────────────────────────────────────────
# 1. TEST-001: print ALL rows
# ─────────────────────────────────────────────
print("=" * 60)
print("TEST-001 TABLE - ALL ROWS")
print("=" * 60)

idx, t001 = find_test_table("TEST-001")
if t001 is None:
    print("TEST-001 table NOT FOUND")
else:
    print(f"Found at table index: {idx}")
    print(f"Number of rows: {len(t001.rows)}\n")
    for r_idx, row in enumerate(t001.rows):
        cells = row.cells
        if len(cells) >= 2:
            label = get_cell_text(cells[0])
            value = get_cell_text(cells[1])
            print(f"Row {r_idx:02d} | Label: {repr(label):<30} | Value: {repr(value[:80])}")
        else:
            texts = [get_cell_text(c) for c in cells]
            print(f"Row {r_idx:02d} | (single/merged cell) {texts}")

# ─────────────────────────────────────────────
# 2. TEST-045: full "Test Input" value
# ─────────────────────────────────────────────
print("\n" + "=" * 60)
print("TEST-045 - FULL 'Test Input' VALUE")
print("=" * 60)

idx45, t045 = find_test_table("TEST-045")
if t045 is None:
    print("TEST-045 table NOT FOUND")
else:
    print(f"Found at table index: {idx45}")
    print(f"Number of rows: {len(t045.rows)}\n")
    for r_idx, row in enumerate(t045.rows):
        cells = row.cells
        if len(cells) >= 2:
            label = get_cell_text(cells[0])
            if "Test Input" in label or "test input" in label.lower():
                print(f"Row {r_idx}: Label = {repr(label)}")
                print(f"\nFULL Test Input content:\n")
                # Get full text including all paragraphs in the cell
                cell = cells[1]
                for para in cell.paragraphs:
                    print(repr(para.text))
                print("\n--- raw cell.text ---")
                print(cell.text)
