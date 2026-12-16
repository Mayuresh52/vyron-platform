import csv
import io

MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_ROWS = 2000

COLUMNS = [
    "full_name",
    "phone",
    "email",
    "gender",
    "date_of_birth",
    "address",
    "emergency_contact",
    "membership_plan",
    "start_date",
    "end_date",
    "amount_paid",
    "payment_method",
]

# Friendly alternatives people actually type in their sheets.
HEADER_ALIASES = {
    "name": "full_name",
    "member_name": "full_name",
    "mobile": "phone",
    "mobile_number": "phone",
    "phone_number": "phone",
    "dob": "date_of_birth",
    "birth_date": "date_of_birth",
    "emergency": "emergency_contact",
    "plan": "membership_plan",
    "amount": "amount_paid",
    "method": "payment_method",
    "mode": "payment_method",
}


class ImportFileError(Exception):
    """A problem with the file as a whole. The message is safe to show the user."""


def normalize_header(cell):
    text = str(cell or "").strip().lower().replace("-", "_").replace(" ", "_")
    return HEADER_ALIASES.get(text, text)


def _blank(value):
    return value is None or (isinstance(value, str) and not value.strip())


def _read_csv(uploaded):
    data = uploaded.read()
    for encoding in ("utf-8-sig", "cp1252"):  # Excel's CSV is often Windows-1252
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise ImportFileError("Could not read the text encoding. Save it as CSV UTF-8.")
    return csv.reader(io.StringIO(text))


def _read_xlsx(uploaded):
    from openpyxl import load_workbook

    try:
        workbook = load_workbook(uploaded, read_only=True, data_only=True)
    except Exception as exc:  # a corrupt file, or not really an .xlsx
        raise ImportFileError("Could not read this Excel file.") from exc
    try:
        if not workbook.worksheets:
            raise ImportFileError("The Excel file has no sheets.")
        yield from workbook.worksheets[0].iter_rows(values_only=True)
    finally:
        workbook.close()


def read_table(uploaded):
    """Return ([(row_number, {column: value}), ...], ignored_column_names).

    Row numbers match the spreadsheet: the header is row 1, the first member row 2.
    """
    if uploaded.size > MAX_FILE_BYTES:
        raise ImportFileError(
            f"The file is too large (the limit is {MAX_FILE_BYTES // (1024 * 1024)} MB)."
        )
    name = (uploaded.name or "").lower()
    if name.endswith(".csv"):
        source = _read_csv(uploaded)
    elif name.endswith(".xlsx"):
        source = _read_xlsx(uploaded)
    else:
        raise ImportFileError("Upload a .csv or .xlsx file.")

    try:
        iterator = iter(source)
        try:
            header_cells = next(iterator)
        except StopIteration:
            raise ImportFileError("The file is empty.")

        headers = [normalize_header(cell) for cell in header_cells]
        missing = [c for c in ("full_name", "phone") if c not in headers]
        if missing:
            raise ImportFileError("Missing required column(s): " + ", ".join(missing) + ".")
        ignored = [
            str(cell)
            for cell, header in zip(header_cells, headers)
            if header not in COLUMNS and not _blank(cell)
        ]

        rows = []
        for row_number, cells in enumerate(iterator, start=2):
            if row_number > MAX_ROWS * 3:
                raise ImportFileError("The file has too many empty or extra rows.")
            record = {h: c for h, c in zip(headers, cells) if h in COLUMNS}
            if all(_blank(value) for value in record.values()):
                continue  # skip blank lines, but keep real row numbers
            if len(rows) >= MAX_ROWS:
                raise ImportFileError(
                    f"Too many rows (the limit is {MAX_ROWS}). Split the file and import in parts."
                )
            rows.append((row_number, record))
    except csv.Error as exc:
        raise ImportFileError("The CSV file is malformed.") from exc

    if not rows:
        raise ImportFileError("No member rows were found below the header.")
    return rows, ignored