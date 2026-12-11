import { useCallback, useEffect, useRef, useState } from "react";

export default function WebcamCapture({ onFrame, actionLabel, disabled, helperText, busy }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(true);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    setStarting(true);
    setError("");
    setReady(false);
    stopStream();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setReady(true);
      }
    } catch (err) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError("Camera blocked. Allow camera access for this site, then retry.");
      } else if (name === "NotFoundError") {
        setError("No camera found. Connect a webcam and retry.");
      } else {
        setError(err.message || "Could not start the camera.");
      }
    } finally {
      setStarting(false);
    }
  }, [stopStream]);

  useEffect(() => {
    startCamera();
    return () => stopStream();
  }, [startCamera, stopStream]);

  async function capture() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !ready) return;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    if (blob) onFrame(blob);
  }

  return (
    <div className="webcam-block">
      <div className={`webcam-wrap ${ready ? "is-live" : ""} ${error ? "is-blocked" : ""}`}>
        <video ref={videoRef} playsInline muted />
        <canvas ref={canvasRef} hidden />
        <div className="face-guide" aria-hidden="true" />
        {starting && !error && <div className="webcam-state">Starting camera…</div>}
        {error && (
          <div className="webcam-state error">
            <strong>Camera unavailable</strong>
            <p>{error}</p>
            <button className="btn primary" type="button" onClick={startCamera}>
              Retry camera
            </button>
          </div>
        )}
        {!error && ready && (
          <div className="webcam-overlay">
            <span className="live-dot" aria-hidden="true" />
            {helperText || "Center your face inside the guide."}
          </div>
        )}
        {busy && <div className="webcam-busy">Working…</div>}
      </div>
      <div className="actions">
        <button
          className="btn primary"
          type="button"
          onClick={capture}
          disabled={!ready || disabled || busy || Boolean(error)}
        >
          {actionLabel || "Capture"}
        </button>
      </div>
    </div>
  );
}
