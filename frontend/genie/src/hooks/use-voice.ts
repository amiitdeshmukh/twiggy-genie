"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type RecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type RecognitionCtor = new () => RecognitionInstance;

function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const subscribe = () => () => {};

/* Browser-native voice ordering: SpeechRecognition (en-IN) + speechSynthesis speak-back. */
export function useVoice(onTranscript: (text: string) => void) {
  const supported = useSyncExternalStore(subscribe, () => Boolean(getRecognitionCtor()), () => false);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const recRef = useRef<RecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      recRef.current?.stop();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  const stopListening = useCallback(() => {
    recRef.current?.stop();
    setListening(false);
  }, []);

  const toggleListening = useCallback(() => {
    if (listening) {
      stopListening();
      return;
    }
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = event.results[i]?.[0]?.transcript?.trim();
        if (piece) parts.push(piece);
      }
      if (parts.length) onTranscript(parts.join(" "));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }, [listening, onTranscript]);

  const speak = useCallback((text: string) => {
    if (!speakReplies || typeof window === "undefined" || !window.speechSynthesis) return;
    stopListening();
    const clean = text.replace(/[*_`#]/g, "").trim();
    if (!clean) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = "en-IN";
    window.speechSynthesis.speak(utterance);
  }, [speakReplies, stopListening]);

  return {
    supported,
    listening,
    speakReplies,
    stopListening,
    toggleListening,
    toggleSpeak: () => setSpeakReplies((on) => {
      if (on && typeof window !== "undefined") window.speechSynthesis?.cancel();
      return !on;
    }),
    speak,
  };
}
