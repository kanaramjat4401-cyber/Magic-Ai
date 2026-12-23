// Single Unified Prompt Composer — ChatGPT style (Attachments + Camera + Voice Mic + Send)
import { useEffect, useRef, useState } from "react";
import { Paperclip, Camera, Mic, ArrowUp, X } from "lucide-react";
import { compressImageFile } from "../utils/imageCompress.js";

export default function Composer({
  inputText,
  onInputChange,
  attachedFiles,
  onAddFiles,
  onRemoveFile,
  onOpenCamera,
  onSend,
  isLoading,
  focusTrigger,
}) {
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const [isListening, setIsListening] = useState(false);
  const [previews, setPreviews] = useState([]);

  // Attached photos ke thumbnail preview URLs manage karna (memory leak bachane ke liye cleanup)
  useEffect(() => {
    const urls = attachedFiles.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [attachedFiles]);

  // Textarea auto-height adjust
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 130) + "px";
  }, [inputText]);

  // Starter card click hone par cursor box ke end me focus karne ke liye
  useEffect(() => {
    if (!focusTrigger) return;
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    el.setSelectionRange(len, len);
  }, [focusTrigger]);

  async function handleFileSelect(e) {
    const selected = Array.from(e.target.files || []);
    e.target.value = "";
    if (!selected.length) return;

    const remainingSlots = Math.max(0, 2 - attachedFiles.length);
    const toProcess = selected.slice(0, remainingSlots);
    const compressed = await Promise.all(toProcess.map((f) => compressImageFile(f)));
    onAddFiles(compressed);
  }

  function handleVoiceInput() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice input Chrome / Edge browser me support hota hai.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      if (spoken) {
        onInputChange(inputText ? `${inputText} ${spoken}` : spoken);
      }
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isLoading) onSend();
    }
  }

  return (
    <footer className="px-4 pb-4 pt-2 shrink-0">
      <div className="max-w-3xl mx-auto">
        <div
          className="rounded-2xl border p-2.5 transition-colors"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow)",
          }}
        >
          {/* Attached Image Thumbnails (Max 2) */}
          {attachedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2 px-1 pb-2.5">
              {attachedFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="relative flex items-center gap-2 p-1.5 pr-2.5 rounded-xl border text-xs"
                  style={{
                    backgroundColor: "var(--surface-2)",
                    borderColor: "var(--border)",
                  }}
                >
                  {previews[idx] && (
                    <img
                      src={previews[idx]}
                      alt={file.name}
                      className="w-10 h-10 object-cover rounded-lg"
                    />
                  )}
                  <div className="flex flex-col">
                    <span className="font-semibold text-[11px]" style={{ color: "var(--accent)" }}>
                      Photo #{idx + 1}
                    </span>
                    <span className="max-w-[110px] truncate text-[11px]" style={{ color: "var(--muted)" }}>
                      {file.name}
                    </span>
                  </div>
                  <button
                    onClick={() => onRemoveFile(idx)}
                    title="Remove photo"
                    className="p-1 rounded-full cursor-pointer hover:opacity-80"
                    style={{ color: "var(--muted)" }}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Input Row */}
          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileSelect}
            />

            <button
              type="button"
              disabled={attachedFiles.length >= 2}
              onClick={() => fileInputRef.current?.click()}
              title={attachedFiles.length >= 2 ? "Max 2 photos allowed" : "Attach up to 2 photos"}
              className="w-9 h-9 rounded-full border flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--surface-2)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <Paperclip size={16} />
            </button>

            <button
              type="button"
              disabled={attachedFiles.length >= 2}
              onClick={onOpenCamera}
              title="Take Live Camera Selfie"
              className="w-9 h-9 rounded-full border flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: "var(--surface-2)",
                borderColor: "var(--border)",
                color: "var(--text)",
              }}
            >
              <Camera size={16} />
            </button>

            <button
              type="button"
              onClick={handleVoiceInput}
              title="Voice Input"
              className="w-9 h-9 rounded-full border flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: isListening ? "var(--accent-soft)" : "var(--surface-2)",
                borderColor: isListening ? "var(--accent)" : "var(--border)",
                color: isListening ? "var(--accent)" : "var(--text)",
              }}
            >
              <Mic size={16} />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Magic AI... (or attach 1–2 photos)"
              className="flex-1 bg-transparent border-none outline-none resize-none text-sm py-2 px-1 leading-relaxed"
              style={{ color: "var(--text)" }}
            />

            <button
              type="button"
              disabled={isLoading || (!inputText.trim() && attachedFiles.length === 0)}
              onClick={onSend}
              title="Send"
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-white cursor-pointer disabled:opacity-40 transition-opacity"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <ArrowUp size={17} />
            </button>
          </div>
        </div>

        <div className="text-center text-[11px] mt-1.5" style={{ color: "var(--muted)" }}>
          Attach 0, 1, or 2 photos &amp; write naturally — Magic AI auto-routes Chat, Vision, Image Gen &amp; Same-Face!
        </div>
      </div>
    </footer>
  );
}
