import { formatDate, formatMoney } from "./format";
import { whatsappLink } from "./whatsapp";

const isLocal = () =>
  ["localhost", "127.0.0.1"].includes(window.location.hostname);

// A WhatsApp link with the receipt written out. The receipt page link is added
// only when the app is online, because a localhost link is useless to a client.
export function receiptWhatsappLink({
  phone,
  gymName,
  memberName,
  number,
  amount,
  paidOn,
  planName,
  token,
  discount,
  cpSpent,
}) {
  const lines = [
    `Hi ${memberName}, thank you for your payment of ${formatMoney(amount)} at ${gymName}.`,
    `Receipt ${number} \u00b7 ${formatDate(paidOn)}${planName ? ` \u00b7 ${planName} plan` : ""}`,
  ];
  if (Number(discount) > 0) {
    lines.push(
      `CP coupon applied${cpSpent ? ` (${cpSpent} CP used)` : ""}: -${formatMoney(discount)}`
    );
  }
  if (token && !isLocal()) {
    lines.push(`View or download your receipt: ${window.location.origin}/receipt/${token}`);
  }
  lines.push("We are glad to have you with us. See you at the gym!");
  return whatsappLink(phone, lines.join("\n"));
}