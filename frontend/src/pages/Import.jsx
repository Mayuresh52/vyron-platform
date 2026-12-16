import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Info,
  Search,
  Undo2,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { api, buildUrl, errorText } from "../api";
import { formatDateTime, formatMoney } from "../format";

const ROW_STYLE = {
  valid: "border border-emerald-500/25 bg-emerald-500/15 text-emerald-300",
  imported: "border border-emerald-500/25 bg-emerald-500/15 text-emerald-300",
  invalid: "border border-rose-500/25 bg-rose-500/15 text-rose-300",
  duplicate: "bg-slate-800 text-slate-300",
  skipped: "bg-slate-800 text-slate-300",
};

const OK_STATUSES = ["valid", "imported"];
const MAX_DRAWN = 200;
const MAX_BYTES = 2 * 1024 * 1024;

const COLUMN_GROUPS = [
  {
    title: "Required",
    cols: [
      { name: "full_name", required: true, hint: "Member's full name (up to 150 chars)" },
      { name: "phone", required: true, hint: "10-digit mobile number (used to skip duplicates)" },
    ],
  },
  {
    title: "Profile (Optional)",
    cols: [
      { name: "email", hint: "Valid email address" },
      { name: "gender", hint: "male, female, or other" },
      { name: "date_of_birth", hint: "YYYY-MM-DD or DD-MM-YYYY" },
      { name: "address", hint: "Street / city (up to 255 chars)" },
      { name: "emergency_contact", hint: "Name or phone (up to 150 chars)" },
    ],
  },
  {
    title: "Plan & Payment (Optional)",
    cols: [
      { name: "membership_plan", hint: "Exact name of a plan in your gym" },
      { name: "start_date", hint: "Required if membership_plan or amount_paid is set" },
      { name: "end_date", hint: "Optional; auto-calculated from plan duration if blank" },
      { name: "amount_paid", hint: "Numeric amount received (e.g. 1500)" },
      { name: "payment_method", hint: "cash, upi, or bank transfer" },
    ],
  },
];

const ALL_COLS = COLUMN_GROUPS.flatMap((g) => g.cols.map((c) => c.name));

const fmtSize = (n) =>
  n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1048576).toFixed(1)} MB`;

function csvCell(v) {
  let s = String(v ?? "");
  if (/^[=@+-]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadErrorRows(batch) {
  const bad = batch.rows.filter((r) => r.status === "invalid");
  const header = [...ALL_COLS, "error_reason"];
  const lines = [header.join(",")];
  bad.forEach((r) => {
    const cells = ALL_COLS.map((c) => {
      if (c === "membership_plan") return csvCell(r.data?.plan_name);
      if (c === "amount_paid") return csvCell(r.data?.amount);
      if (c === "payment_method") return csvCell(r.data?.method);
      return csvCell(r.data?.[c]);
    });
    cells.push(csvCell((r.errors || []).join("; ")));
    lines.push(cells.join(","));
  });
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `import_errors_${batch.filename.replace(/\.[^.]+$/, "")}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}

function Stepper({ step }) {
  const steps = ["Upload Spreadsheet", "Review & Validate", "Confirm Import"];
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const current = n === step;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                done || current
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-800 text-slate-400 ring-1 ring-white/10"
              }`}
            >
              {done ? <Check size={13} /> : n}
            </span>
            <span
              className={
                current
                  ? "font-bold text-slate-100"
                  : done
                    ? "font-medium text-emerald-400"
                    : "text-slate-500"
              }
            >
              {label}
            </span>
            {n < steps.length && <span className="mx-1 h-px w-6 bg-white/10" />}
          </li>
        );
      })}
    </ol>
  );
}

function Dropzone({ file, onFile, onError }) {
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);

  function take(f) {
    if (!f) return;
    if (!/\.(csv|xlsx)$/i.test(f.name)) {
      return onError("Please choose a .csv or .xlsx spreadsheet file.");
    }
    if (f.size > MAX_BYTES) {
      return onError("File exceeds 2 MB. Split it into smaller batches and try again.");
    }
    onError("");
    onFile(f);
  }

  if (file) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/[0.07] p-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <FileSpreadsheet size={22} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-100">{file.name}</p>
            <p className="text-xs text-slate-400">{fmtSize(file.size)} · Ready to validate</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onFile(null)}
          aria-label="Remove selected file"
          className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X size={17} />
        </button>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
      className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-9 text-center transition-colors ${
        over
          ? "border-emerald-400 bg-emerald-500/10"
          : "border-white/15 bg-slate-950/50 hover:border-emerald-500/50 hover:bg-slate-950/80"
      }`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
        <UploadCloud size={24} />
      </div>
      <p className="text-sm font-medium text-slate-200">
        Drag &amp; drop your <span className="font-semibold text-emerald-400">.csv</span> or{" "}
        <span className="font-semibold text-emerald-400">.xlsx</span> file here, or click to browse
      </p>
      <p className="text-xs text-slate-500">Maximum 2,000 rows · 2 MB file size limit</p>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx"
        className="hidden"
        onChange={(e) => {
          take(e.target.files[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export default function Import() {
  const [batch, setBatch] = useState(null);
  const [ignored, setIgnored] = useState([]);
  const [history, setHistory] = useState(null);
  const [gymPlans, setGymPlans] = useState([]);
  const [file, setFile] = useState(null);

  const [filter, setFilter] = useState("problems");
  const [rowSearch, setRowSearch] = useState("");
  const [copiedCol, setCopiedCol] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(() => {
    try {
      return localStorage.getItem("gym-import-history-open") === "1";
    } catch {
      return false;
    }
  });

  function toggleHistory() {
    const next = !historyOpen;
    setHistoryOpen(next);
    try {
      localStorage.setItem("gym-import-history-open", next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }

  useEffect(() => {
    let cancelled = false;
    api("/imports/")
      .then((result) => !cancelled && setHistory(result.results || []))
      .catch((err) => !cancelled && setError(errorText(err)));
    return () => {
      cancelled = true;
    };
  }, [reload]);

  useEffect(() => {
    let cancelled = false;
    api("/plans/")
      .then((data) => {
        if (!cancelled) {
          const list = Array.isArray(data) ? data : data?.results || [];
          setGymPlans(list.filter((p) => p.is_active));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRows = useMemo(() => {
    if (!batch?.rows) return [];
    const q = rowSearch.trim().toLowerCase();
    return batch.rows.filter((row) => {
      if (filter === "valid" && !OK_STATUSES.includes(row.status)) return false;
      if (filter === "invalid" && row.status !== "invalid") return false;
      if (filter === "duplicate" && row.status !== "duplicate" && row.status !== "skipped")
        return false;
      if (filter === "problems" && OK_STATUSES.includes(row.status)) return false;

      if (q) {
        const name = (row.data?.full_name || "").toLowerCase();
        const phone = (row.data?.phone || "").toLowerCase();
        const plan = (row.data?.plan_name || "").toLowerCase();
        return name.includes(q) || phone.includes(q) || plan.includes(q);
      }
      return true;
    });
  }, [batch, filter, rowSearch]);

  function copyText(text, label) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCol(label);
    setTimeout(() => setCopiedCol(""), 1500);
  }

  async function upload(event) {
    event.preventDefault();
    if (!file) return;
    setError("");
    setNotice("");
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    try {
      const result = await api("/imports/", { method: "POST", body: form });
      setIgnored(result.ignored_columns || []);
      setBatch(result);
      setRowSearch("");
      setFilter(result.invalid_count + result.duplicate_count > 0 ? "problems" : "all");
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function openBatch(id) {
    setError("");
    try {
      const detail = await api(`/imports/${id}/`);
      setIgnored([]);
      setRowSearch("");
      setBatch(detail);
      setFilter(detail.status === "completed" ? "all" : "problems");
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function confirm() {
    if (!window.confirm(`Import ${batch.valid_count} valid member(s) into your gym?`)) return;
    setError("");
    setBusy(true);
    try {
      const result = await api(`/imports/${batch.id}/confirm/`, { method: "POST" });
      setBatch(result);
      setFilter("all");
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function undo(item) {
    const ok = window.confirm(
      `Undo “${item.filename}”?\n\nThe ${item.imported_count} imported members will be deactivated, their memberships cancelled and their payments voided. Nothing is deleted. This only works within 24 hours and if none of them have checked in or paid since.`,
    );
    if (!ok) return;
    setError("");
    setNotice("");
    try {
      await api(`/imports/${item.id}/undo/`, { method: "POST" });
      setNotice(`Import “${item.filename}” was undone.`);
      setBatch(null);
      setFile(null);
      setReload((n) => n + 1);
    } catch (err) {
      setError(errorText(err));
    }
  }

  function startOver() {
    setBatch(null);
    setFile(null);
    setIgnored([]);
    setRowSearch("");
    setError("");
  }

  // ---- Stage 1: Upload & Schema Guide ----------------------------------
  if (batch === null) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Compact Command Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              Import Members
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Bulk-onboard members, active plans, and initial payments from CSV or Excel
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(ALL_COLS.join(","), "all-headers")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-white/20"
            >
              {copiedCol === "all-headers" ? (
                <>
                  <Check size={13} className="text-emerald-400" /> Copied CSV Headers
                </>
              ) : (
                <>
                  <Copy size={13} className="text-slate-400" /> Copy Headers
                </>
              )}
            </button>

            <a
              href={buildUrl("/imports/template/")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Download size={14} /> Download Template (CSV)
            </a>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-200"
          >
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="p-1 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 size={14} className="text-emerald-400" />
              {notice}
            </span>
            <button type="button" onClick={() => setNotice("")} className="p-1 hover:text-white">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Main Upload Card */}
        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
            <Stepper step={1} />
            <span className="text-[11px] text-slate-400">
              Preview first · Nothing saves until you confirm
            </span>
          </div>

          <form onSubmit={upload} className="space-y-4">
            <Dropzone file={file} onFile={setFile} onError={setError} />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-400">
                Existing members matched by phone number are safely skipped and never overwritten.
              </p>
              <button
                type="submit"
                disabled={!file || busy}
                className="shrink-0 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {busy ? "Validating Rows..." : "Upload & Preview"}
              </button>
            </div>
          </form>

          {/* Column Schema Reference */}
          <div className="space-y-3 border-t border-white/[0.06] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Supported Spreadsheet Columns (Click any pill to copy)
              </p>
              {copiedCol && copiedCol !== "all-headers" && (
                <span className="text-[11px] font-semibold text-emerald-400">
                  Copied &ldquo;{copiedCol}&rdquo;
                </span>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              {COLUMN_GROUPS.map((grp) => (
                <div
                  key={grp.title}
                  className="rounded-xl border border-white/[0.06] bg-slate-950/60 p-3.5"
                >
                  <p className="mb-2 text-[11px] font-semibold text-slate-300">{grp.title}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.cols.map((col) => (
                      <button
                        key={col.name}
                        type="button"
                        title={col.hint}
                        onClick={() => copyText(col.name, col.name)}
                        className={`rounded-md px-2 py-1 font-mono text-[11px] transition ${
                          col.required
                            ? "border border-emerald-500/30 bg-emerald-500/15 font-semibold text-emerald-300 hover:bg-emerald-500/25"
                            : "bg-slate-800/90 text-slate-300 hover:bg-slate-700"
                        }`}
                      >
                        {col.name}
                        {col.required ? "*" : ""}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Active Plan Names Helper */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.05] bg-slate-950/50 px-3.5 py-2.5 text-xs text-slate-400">
              <Info size={14} className="shrink-0 text-sky-400" />
              <span>
                A membership is created only when both <strong className="text-slate-200">membership_plan</strong> and{" "}
                <strong className="text-slate-200">start_date</strong> are filled.
              </span>
              {gymPlans.length > 0 && (
                <span className="flex flex-wrap items-center gap-1.5">
                  <span>Your active plans:</span>
                  {gymPlans.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => copyText(p.name, p.name)}
                      title="Click to copy exact plan name"
                      className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-emerald-300 hover:bg-white/10"
                    >
                      {p.name}
                    </button>
                  ))}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Collapsible Earlier Imports */}
        <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/75">
          <h2>
            <button
              type="button"
              onClick={toggleHistory}
              aria-expanded={historyOpen}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-white/[0.03]"
            >
              <span className="flex items-center gap-2.5">
                <History size={15} className="text-slate-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Earlier Imports
                </span>
                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] font-bold text-slate-300">
                  {history ? history.length : 0}
                </span>
              </span>
              <ChevronDown
                size={18}
                className={`text-slate-400 transition-transform duration-200 ${
                  historyOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </h2>

          {historyOpen && (
            <div className="border-t border-white/[0.06] p-4 sm:p-5">
              {history === null ? (
                <div className="skeleton h-16 rounded-xl" />
              ) : history.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  No import batches yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {history.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-slate-950/60 p-3.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-100">
                            {item.filename}
                          </p>
                          {item.undone_at && (
                            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                              Undone
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {formatDateTime(item.created_at)}
                          {item.created_by_name ? ` · by ${item.created_by_name}` : ""}
                        </p>
                        <button
                          type="button"
                          onClick={() => openBatch(item.id)}
                          className="text-left text-xs text-slate-300 hover:text-emerald-400 hover:underline"
                        >
                          {item.status === "completed"
                            ? `${item.imported_count} imported · ${item.duplicate_count} skipped · ${item.invalid_count} errors`
                            : `Preview only · ${item.valid_count} ready · ${item.duplicate_count} skipped · ${item.invalid_count} errors`}
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {item.can_undo && (
                          <button
                            type="button"
                            onClick={() => undo(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
                          >
                            <Undo2 size={13} /> Undo Import
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openBatch(item.id)}
                          className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
                        >
                          View
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ---- Stage 2 & 3: Validation Preview or Completed Summary ------------
  const completed = batch.status === "completed";
  const warningCount = batch.rows.filter((row) => row.warnings.length > 0).length;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-100 sm:text-2xl">
              {batch.filename}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                batch.undone_at
                  ? "bg-slate-800 text-slate-400"
                  : completed
                    ? "border border-emerald-500/25 bg-emerald-500/15 text-emerald-300"
                    : "border border-amber-500/25 bg-amber-500/15 text-amber-300"
              }`}
            >
              {batch.undone_at
                ? "Undone"
                : completed
                  ? "Import Completed"
                  : "Preview · Not Saved Yet"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {batch.total_rows} total rows parsed from spreadsheet
          </p>
        </div>

        <button
          type="button"
          onClick={startOver}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/5"
        >
          <ArrowLeft size={13} />
          {completed ? "Import Another File" : "Choose Different File"}
        </button>
      </header>

      <Stepper step={completed ? 3 : 2} />

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* 3-Card Batch Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
            {completed ? "Imported" : "Ready to Import"}
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-400">
            {completed ? batch.imported_count : batch.valid_count}
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-slate-900/80 p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Skipped Duplicates
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-200">
            {batch.duplicate_count}
          </p>
        </div>

        <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.07] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-300/80">
            Errors to Fix
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-rose-400">
            {batch.invalid_count}
          </p>
        </div>
      </div>

      {ignored.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Ignored unrecognized columns: <strong>{ignored.join(", ")}</strong>
        </div>
      )}

      {!completed && warningCount > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
          <span>
            <strong>{warningCount}</strong> row(s) will be imported{" "}
            <strong>without a membership</strong> because either{" "}
            <code>membership_plan</code> or <code>start_date</code> is blank.
          </span>
        </div>
      )}

      {/* Primary Action Bar */}
      {!completed ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-slate-900/80 p-4">
          <p className="max-w-lg text-xs text-slate-400">
            Invalid and duplicate rows are skipped automatically. You can import the valid rows now, download the error rows, fix them in Excel, and re-upload.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {batch.invalid_count > 0 && (
              <button
                type="button"
                onClick={() => downloadErrorRows(batch)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08]"
              >
                <Download size={14} /> Download {batch.invalid_count} Error Row(s)
              </button>
            )}
            <button
              type="button"
              onClick={confirm}
              disabled={busy || batch.valid_count === 0}
              className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {busy ? "Importing..." : `Confirm & Import ${batch.valid_count} Member(s)`}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
          <Link
            to="/members"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <Users size={14} /> View Members Directory
          </Link>
          {batch.can_undo && (
            <button
              type="button"
              onClick={() => undo(batch)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
            >
              <Undo2 size={14} /> Undo This Import
            </button>
          )}
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-white/[0.08] bg-slate-900/85 p-1 text-xs">
          {[
            { id: "problems", label: "Needs Attention" },
            { id: "invalid", label: "Errors" },
            { id: "duplicate", label: "Duplicates" },
            { id: "valid", label: completed ? "Imported" : "Valid" },
            { id: "all", label: "All Rows" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`rounded-lg px-3 py-1 font-semibold transition ${
                filter === t.id
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
          />
          <input
            type="search"
            value={rowSearch}
            onChange={(e) => setRowSearch(e.target.value)}
            placeholder="Filter rows by name, phone, plan..."
            className="w-56 rounded-xl border border-white/10 bg-slate-900/85 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Rows List */}
      {filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.07] bg-slate-900/60 py-8 text-center text-xs text-slate-400">
          No rows match the selected filter.
        </div>
      ) : (
        <ul className="space-y-2">
          {filteredRows.slice(0, MAX_DRAWN).map((row) => (
            <li
              key={row.row}
              className="rounded-xl border border-white/[0.07] bg-slate-900/80 p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      Row {row.row}
                    </span>
                    <p className="text-sm font-bold text-slate-100">
                      {row.data.full_name || "(no name)"}
                    </p>
                    <span className="text-xs text-slate-400">
                      {row.data.phone || "(no phone)"}
                    </span>
                  </div>

                  {/* Parsed Plan & Payment Preview */}
                  {(row.data.plan_name || row.data.amount) && (
                    <p className="mt-1 text-xs text-slate-400">
                      {row.data.plan_name && (
                        <span>
                          Plan: <strong className="text-slate-200">{row.data.plan_name}</strong>{" "}
                          ({row.data.start_date} → {row.data.end_date})
                        </span>
                      )}
                      {row.data.amount && (
                        <span>
                          {row.data.plan_name ? " · " : ""}
                          Paid: <strong className="text-emerald-400">{formatMoney(row.data.amount)}</strong>{" "}
                          ({row.data.method})
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    ROW_STYLE[row.status] || "bg-slate-800 text-slate-300"
                  }`}
                >
                  {row.status}
                </span>
              </div>

              {(row.errors || []).map((message) => (
                <p
                  key={message}
                  className="mt-2 flex items-center gap-1.5 text-xs text-rose-400"
                >
                  <AlertCircle size={13} className="shrink-0" />
                  <span>{message}</span>
                </p>
              ))}

              {(row.warnings || []).map((message) => (
                <p
                  key={message}
                  className="mt-2 flex items-center gap-1.5 text-xs text-amber-300"
                >
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>{message}</span>
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}

      {filteredRows.length > MAX_DRAWN && (
        <p className="text-xs text-slate-500">
          Showing the first {MAX_DRAWN} of {filteredRows.length} matching rows. The summary counts above cover the entire file.
        </p>
      )}
    </div>
  );
}