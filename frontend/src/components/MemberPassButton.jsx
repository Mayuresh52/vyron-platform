import { useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, MessageCircle, Printer, QrCode, RefreshCw, X } from "lucide-react";
import { api, errorText } from "../api";
import { whatsappLink } from "../whatsapp";

// Opens a printable member pass. The scan code is fetched only when the button is clicked.
export default function MemberPassButton({ member }) {
  const [pass, setPass] = useState(null);
  const [qr, setQr] = useState("");
  const [linkToken, setLinkToken] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function open() {
    setError("");
    setBusy(true);
    try {
      const data = await api(`/members/${member.id}/pass/`);
      setQr(await QRCode.toDataURL(data.code, { width: 280, margin: 1, errorCorrectionLevel: "M" }));
      const link = await api(`/members/${member.id}/pass-link/`, { method: "POST" });
      setLinkToken(link.token);
      setPass(data);
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  }

  function close() {
    setPass(null);
    setQr("");
    setLinkToken("");
    setCopied(false);
  }

  const pageUrl = linkToken ? `${window.location.origin}/m/${linkToken}` : "";
  const waHref = pass
    ? whatsappLink(
        member.phone,
        `Hi ${pass.full_name}, here is your ${pass.gym_name} member pass with your CP points and rank: ${pageUrl}`
      )
    : null;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Copy this link:", pageUrl);
    }
  }

  async function resetLink() {
    if (
      !window.confirm(
        "Reset this member's link? The old link stops working immediately. You will need to send the new link."
      )
    )
      return;
    setError("");
    try {
      await api(`/members/${member.id}/pass-link/`, { method: "DELETE" });
      const link = await api(`/members/${member.id}/pass-link/`, { method: "POST" });
      setLinkToken(link.token);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <div>
      <button
        onClick={open}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-800 disabled:opacity-50"
      >
        <QrCode size={16} />
        {busy ? "Loading..." : "Member pass"}
      </button>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}

      {pass && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          {/* When printing, show only the card. */}
          <style>{`@media print { body * { visibility: hidden; } #member-pass, #member-pass * { visibility: visible; } #member-pass { position: fixed; left: 0; top: 0; } }`}</style>
          <div className="space-y-4">
            <div id="member-pass" className="w-80 rounded-2xl bg-white p-6 text-center text-slate-900">
              <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">{pass.gym_name}</p>
              <img src={qr} alt="Member QR pass" className="mx-auto my-3 h-56 w-56" />
              <p className="text-xl font-bold">{pass.full_name}</p>
              <p className="mt-1 break-all font-mono text-xs text-slate-500">{pass.code}</p>
              <p className="mt-2 text-xs text-slate-400">Personal pass. Do not share.</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 rounded-xl bg-slate-950 p-3">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-emerald-400"
              >
                <Printer size={16} /> Print
              </button>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 px-4 py-2 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/10"
                >
                  <MessageCircle size={16} /> Send link on WhatsApp
                </a>
              )}
              <button
                onClick={copyLink}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-500 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy link"}
              </button>
              <button
                onClick={resetLink}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-500 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
              >
                <RefreshCw size={16} /> Reset link
              </button>
              <button
                onClick={close}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-500 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
              >
                <X size={16} /> Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}