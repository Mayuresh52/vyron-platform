import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  MessageSquarePlus,
  Send,
  Star,
} from "lucide-react";

const OWNER_GMAIL = "mayureshchilka42@gmail.com";
const WHATSAPP_NUMBER = "919822189548";

const CATEGORIES = [
  "Feature Request",
  "UI / UX Polish",
  "Bug / Issue",
  "Pricing & Onboarding",
  "General Feedback",
];

function VyronLogo({ className = "h-8 w-8" }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="11"
        fill="#091312"
        stroke="#10B981"
        strokeOpacity="0.45"
        strokeWidth="1.5"
      />
      <path d="M11 12.5L20 28.5L29 12.5H24.2L20 20.5L15.8 12.5H11Z" fill="#34D399" />
      <path d="M17.5 11.5L20 16L22.5 11.5H17.5Z" fill="#A7F3D0" />
    </svg>
  );
}

export default function FeedbackPage() {
  const [category, setCategory] = useState("Feature Request");
  const [rating, setRating] = useState(5);
  const [name, setName] = useState("");
  const [gymName, setGymName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [sentNotice, setSentNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  const subject = `[VYRON Feedback · ${category}]${gymName.trim() ? ` — ${gymName.trim()}` : ""}`;

  const formattedBody = [
    `Category: ${category}`,
    `Rating: ${rating} / 5 stars`,
    name.trim() ? `Name: ${name.trim()}` : null,
    gymName.trim() ? `Gym Name: ${gymName.trim()}` : null,
    contact.trim() ? `Reply Contact: ${contact.trim()}` : null,
    "",
    "Feedback:",
    message.trim(),
  ]
    .filter((line) => line !== null)
    .join("\n");

  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    OWNER_GMAIL
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(formattedBody)}`;

  const mailtoUrl = `mailto:${OWNER_GMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(formattedBody)}`;

  const whatsappFallbackUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `${subject}\n\n${formattedBody}`
  )}`;

  function handleSendGmail(e) {
    e.preventDefault();
    if (!message.trim()) return;
    window.open(gmailComposeUrl, "_blank", "noopener,noreferrer");
    setSentNotice(true);
  }

  async function handleCopy() {
    const fullText = `To: ${OWNER_GMAIL}\nSubject: ${subject}\n\n${formattedBody}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  const inputCls =
    "w-full rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-400 focus:outline-none";

  return (
    <div className="min-h-screen bg-[#05080e] text-slate-100 selection:bg-emerald-500 selection:text-slate-950">
      {/* Ambient Top Glow */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-44 left-1/2 h-[460px] w-[860px] -translate-x-1/2 rounded-full bg-emerald-500/[0.08] blur-[140px]" />
      </div>

      {/* Top Bar */}
      <header className="border-b border-white/[0.07] bg-[#05080e]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-8">
          <Link to="/" className="flex items-center gap-3">
            <VyronLogo />
            <div>
              <span
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                className="block text-base font-extrabold tracking-wider text-white"
              >
                VYRON
              </span>
              <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-400">
                Own Your Performance
              </span>
            </div>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/25 hover:text-white"
          >
            <ArrowLeft size={14} /> Back to Home
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-8 sm:py-16">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-bold text-emerald-300">
            <MessageSquarePlus size={13} /> Direct Founder Inbox
          </span>
          <h1
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
          >
            Help Shape VYRON.
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm text-slate-400">
            Share feature ideas, UI suggestions, or workflow feedback directly to{" "}
            <span className="font-semibold text-emerald-400">{OWNER_GMAIL}</span>.
          </p>
        </div>

        {sentNotice && (
          <div
            role="status"
            className="mt-6 flex items-start gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs text-emerald-200"
          >
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-400" />
            <div>
              <p className="font-bold text-white">Gmail compose opened with your feedback!</p>
              <p className="mt-0.5 text-emerald-200/80">
                Simply click <strong>Send</strong> inside Gmail to deliver it to{" "}
                <span className="underline">{OWNER_GMAIL}</span>. If Gmail didn&apos;t open, use{" "}
                <a href={mailtoUrl} className="font-semibold text-white underline">
                  Open Default Mail App
                </a>{" "}
                below.
              </p>
            </div>
          </div>
        )}

        <form
          onSubmit={handleSendGmail}
          className="mt-8 space-y-6 rounded-2xl border border-white/10 bg-[#0b111d] p-5 shadow-2xl sm:p-8"
        >
          {/* Category Pills */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
              1. What is this about?
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    category === cat
                      ? "border-emerald-500 bg-emerald-500 text-slate-950"
                      : "border-white/10 bg-slate-950/70 text-slate-300 hover:border-white/25"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Star Rating */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
              2. Overall Experience Rating
            </label>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setRating(num)}
                  aria-label={`Rate ${num} out of 5 stars`}
                  className="rounded-lg p-1.5 transition hover:bg-white/5"
                >
                  <Star
                    size={22}
                    className={
                      num <= rating
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-600 hover:text-slate-400"
                    }
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-semibold text-slate-400">{rating} / 5</span>
            </div>
          </div>

          {/* Optional Sender Info */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Your Name <span className="text-slate-500">(Optional)</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rahul Patil"
                className={inputCls}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Gym Name <span className="text-slate-500">(Optional)</span>
              </label>
              <input
                type="text"
                value={gymName}
                onChange={(e) => setGymName(e.target.value)}
                placeholder="e.g. Iron Hub Fitness"
                className={inputCls}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                Email or Phone <span className="text-slate-500">(For reply)</span>
              </label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="you@example.com"
                className={inputCls}
              />
            </div>
          </div>

          {/* Feedback Message */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">
              Your Feedback <span className="text-emerald-400">*</span>
            </label>
            <textarea
              required
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us what you love, what feels slow, or what feature you want next in VYRON..."
              className={inputCls}
            />
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="submit"
              disabled={!message.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-45"
            >
              <Send size={16} />
              Send Directly via Gmail
              <ExternalLink size={14} />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={message.trim() ? mailtoUrl : `mailto:${OWNER_GMAIL}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-white/25"
              >
                <Mail size={14} className="text-emerald-400" /> Mail App
              </a>

              <button
                type="button"
                onClick={handleCopy}
                disabled={!message.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-white/25 disabled:opacity-40"
              >
                {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                {copied ? "Copied" : "Copy"}
              </button>

              <a
                href={whatsappFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <MessageCircle size={14} /> WhatsApp
              </a>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}