// Live Webcam Selfie Modal — Browser getUserMedia API se seedha photo click karne ke liye
import { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, Check, X } from "lucide-react";
//kkkk
const a = 15
export default function CameraModal({ isOpen, onClose, onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [capturedUrl, setCapturedUrl] = useState(null);
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    setCapturedUrl(null);
    setCapturedBlob(null);
    setError("");

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setError("Camera access nahi mila. Browser permission allow karein ya Upload button use karein.");
      }
    }

    startCamera();

    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  function takePhoto() {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setCapturedBlob(blob);
        setCapturedUrl(URL.createObjectURL(blob));
      },
      "image/jpeg",
      0.9
    );
  }

  function handleRetake() {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl(null);
    setCapturedBlob(null);
  }

  function handleUsePhoto() {
    if (!capturedBlob) return;
    const file = new File([capturedBlob], `selfie_${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    onCapture(file);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div
        className="w-full max-w-md rounded-2xl border overflow-hidden"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
          boxShadow: "var(--shadow)",
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ borderColor: "var(--border)" }}
        >
          <span className="font-semibold text-sm flex items-center gap-2">
            <Camera size={16} style={{ color: "var(--accent)" }} />
            Live Camera Capture
          </span>
          <button
            onClick={onClose}
            className="p-1 rounded-lg cursor-pointer"
            style={{ color: "var(--muted)" }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          <div
            className="w-full aspect-video rounded-xl overflow-hidden flex items-center justify-center border"
            style={{ backgroundColor: "#09090b", borderColor: "var(--border)" }}
          >
            {error ? (
              <p className="text-xs text-center px-6" style={{ color: "var(--muted)" }}>
                {error}
              </p>
            ) : capturedUrl ? (
              <img src={capturedUrl} alt="Captured" className="w-full h-full object-cover" />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              onClick={onClose}
              className="px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--surface-2)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              Cancel
            </button>

            {!error && !capturedUrl && (
              <button
                onClick={takePhoto}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: "var(--accent)" }}
              >
                <Camera size={14} /> Capture Selfie
              </button>
            )}

            {capturedUrl && (
              <>
                <button
                  onClick={handleRetake}
                  className="px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--surface-2)",
                    borderColor: "var(--border)",
                    color: "var(--text)",
                  }}
                >
                  <RotateCcw size={13} /> Retake
                </button>
                <button
                  onClick={handleUsePhoto}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: "var(--green)" }}
                >
                  <Check size={14} /> Attach Photo
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
