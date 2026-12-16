/**
 * Lazy-load Razorpay Checkout script on demand.
 * Keeps initial page load fast — script only fetches when the member clicks Pay Online.
 */

let loadPromise = null;

export function loadRazorpay() {
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve(window.Razorpay);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(window.Razorpay);
    script.onerror = () => reject(new Error("Failed to load Razorpay Checkout."));
    document.head.appendChild(script);
  });

  return loadPromise;
}

export function isRazorpayConfigured(keyId) {
  return Boolean(keyId && keyId.startsWith("rzp_"));
}
