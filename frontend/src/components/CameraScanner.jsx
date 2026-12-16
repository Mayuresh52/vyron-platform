import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { X } from "lucide-react";

const PAUSE_MS = 3000; // after a scan, ignore the camera for a moment so one pass is never scanned twice
const MAX_WIDTH = 640; // a smaller picture is enough for a QR and keeps the laptop cool

// Opens the webcam, reads GM- passes, and hands each code to onCode.
// The page shows it when the camera icon in the search box is pressed.
export default function CameraScanner({ onCode, onClose }) {
  const [error, setError] = useState("");
  const videoRef = useRef(null);
  const latest = useRef(onCode);
  latest.current = onCode; // always call the newest version without restarting the camera

  useEffect(() => {
    let stream = null;
    let frame = 0;
    let stopped = false;
    let pausedUntil = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function tick() {
      if (stopped) return;
      const video = videoRef.current;
      if (video && video.readyState === video.HAVE_ENOUGH_DATA && Date.now() >= pausedUntil) {
        const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
        const text = found ? found.data.trim() : "";
        if (/^GM-/i.test(text)) {
          pausedUntil = Date.now() + PAUSE_MS;
          latest.current(text);
        }
      }
      frame = requestAnimationFrame(tick);
    }

    async function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("The camera is not available here. It needs HTTPS or localhost.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
      } catch {
        setError("Could not open the camera. Allow camera access in the browser and try again.");
        return;
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => {});
      tick();
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      if (stream) stream.getTracks().forEach((t) => t.stop()); // switches the camera light off
    };
  }, []);

  return (
    <div className="space-y-2 rounded-2xl bg-slate-800/50 p-3">
      {error ? (
        <p className="text-sm text-red-400">{error}</p>
      ) : (
        <video
          ref={videoRef}
          muted
          playsInline
          className="mx-auto h-64 w-full max-w-md rounded-lg bg-black object-cover"
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-400">Hold a member pass in front of the camera.</p>
        <button
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800"
        >
          <X size={14} /> Close camera
        </button>
      </div>
    </div>
  );
}