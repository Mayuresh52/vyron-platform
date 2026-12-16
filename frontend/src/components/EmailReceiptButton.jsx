import { useState } from "react";
import { Mail } from "lucide-react";
import { api, errorText } from "../api";

// One button used on every screen that shows a receipt.
export default function EmailReceiptButton({
  paymentId,
  name = "",
  label = "Email",
  iconSize = 16,
  className = "flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-sky-400 hover:bg-slate-700",
}) {
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [message, setMessage] = useState("");

  async function send() {
    setState("sending");
    setMessage("");
    try {
      const result = await api(`/payments/${paymentId}/email-receipt/`, { method: "POST" });
      setState("sent");
      setMessage(`Sent to ${result.emailed_to}`);
    } catch (err) {
      setState("error");
      setMessage(errorText(err));
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={send}
        disabled={state === "sending"}
        title={name ? `Email receipt to ${name}` : "Email receipt"}
        className={`${className} disabled:opacity-50`}
      >
        <Mail size={iconSize} />
        {state === "sending" ? "Sending..." : label}
      </button>
      {state === "sent" && <span className="text-xs text-emerald-400">{message}</span>}
      {state === "error" && <span className="text-xs text-red-400">{message}</span>}
    </span>
  );
}