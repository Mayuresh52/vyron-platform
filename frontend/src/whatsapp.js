// Builds a WhatsApp "click to chat" link with a message already typed.
// It opens WhatsApp (app or WhatsApp Web) and the staff member presses Send.
// Indian numbers: a 10-digit number gets the +91 country code added.
export function whatsappLink(phone, message) {
  let digits = String(phone || "").replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return null;
  if (digits.length === 10) digits = `91${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
