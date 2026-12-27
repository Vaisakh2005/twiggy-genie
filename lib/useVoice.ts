"use client";

import { useEffect, useRef, useState } from "react";

const AUTO_KEY = "genie-read-aloud";

function spoken(text: string) {
  return text
    .replace(/(?: -)? ?🌶+/gu, "")
    .replace(/Order ID: \S+/g, "")
    .replace(/\bRs\.?\s*(\d+)/g, "$1 rupees")
    .replace(/₹\s*(\d+)/g, "$1 rupees")
    .replace(/\bmins?\b/g, "minutes")
    .replace(/°C/g, " degrees");
}

// Short pieces, because some browsers cut off long speech.
function pieces(text: string) {
  return spoken(text).split("\n").flatMap((l) => l.match(/.{1,180}(\s|$)|\S+/g) ?? []).filter((p) => p.trim());
}

// Records with MediaRecorder and turns the audio into 16 kHz mono WAV.
async function toWav(blob: Blob) {
  const ctx = new AudioContext();
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  await ctx.close();
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * rate), rate);
  const source = offline.createBufferSource();
  source.buffer = audio;
  source.connect(offline.destination);
  source.start();
  const data = (await offline.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + data.length * 2));
  const word = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + data.length * 2, true);
  word(8, "WAVE");
  word(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, data.length * 2, true);
  data.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return new Blob([view], { type: "audio/wav" });
}

export function useVoice(token: string, onText: (text: string) => void) {
  const [auto, setAuto] = useState(false);
  const [speaking, setSpeaking] = useState<number | null>(null);
  const [mic, setMic] = useState<"idle" | "recording" | "working">("idle");
  const [error, setError] = useState("");
  const autoRef = useRef(false);
  const run = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const keep = useRef<SpeechSynthesisUtterance[]>([]);

  useEffect(() => {
    try {
      autoRef.current = localStorage.getItem(AUTO_KEY) === "1";
      setAuto(autoRef.current);
    } catch {}
    window.speechSynthesis?.getVoices();
    return () => window.speechSynthesis?.cancel();
  }, []);

  function stop() {
    run.current++;
    window.speechSynthesis?.cancel();
    setSpeaking(null);
  }

  function speak(id: number, text: string) {
    stop();
    const synth = window.speechSynthesis;
    if (!synth) return setError("This browser cannot read aloud.");
    const mine = run.current;
    const list = pieces(text).map((p) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = "en-IN";
      u.onerror = (e) => {
        if (mine !== run.current) return;
        setSpeaking(null);
        setError(`Could not read aloud (${e.error}).`);
      };
      return u;
    });
    if (!list.length) return;
    list[list.length - 1].onend = () => {
      if (mine === run.current) setSpeaking(null);
    };
    keep.current = list; // stops the browser discarding them before they end
    setError("");
    setSpeaking(id);
    list.forEach((u) => synth.speak(u));
  }

  // Call from a click: iPhone browsers only allow speech that starts there.
  function unlock() {
    if (autoRef.current) window.speechSynthesis?.speak(new SpeechSynthesisUtterance(""));
  }

  function autoSpeak(id: number, text: string) {
    if (autoRef.current) speak(id, text);
  }

  function toggleAuto() {
    autoRef.current = !autoRef.current;
    setAuto(autoRef.current);
    try {
      localStorage.setItem(AUTO_KEY, autoRef.current ? "1" : "0");
    } catch {}
    if (autoRef.current) unlock();
    else stop();
  }

  async function toggleMic() {
    if (recorder.current) return recorder.current.stop();
    setError("");
    stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const timer = setTimeout(() => rec.state === "recording" && rec.stop(), 20000);
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        clearTimeout(timer);
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setMic("working");
        try {
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "audio/wav", Authorization: `Bearer ${token}` },
            body: await toWav(new Blob(chunks, { type: rec.mimeType })),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error ?? `Transcription failed (${res.status})`);
          if (!data.text) throw new Error("No speech heard. Try again.");
          onText(data.text);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Voice input failed.");
        }
        setMic("idle");
      };
      recorder.current = rec;
      rec.start();
      setMic("recording");
    } catch (e) {
      setError(`Mic error: ${e instanceof Error ? e.name : "unknown"}. Allow the mic for this site.`);
    }
  }

  return { auto, speaking, mic, error, speak, stop, autoSpeak, unlock, toggleAuto, toggleMic };
}
