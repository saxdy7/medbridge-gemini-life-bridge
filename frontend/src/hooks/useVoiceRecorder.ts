"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration, PREFERRED_AUDIO_TYPES } from "@/lib/intake";

/** Which voice-note message to show; each is an i18n key. */
export type VoiceStatus = "voiceReady" | "voiceRecording" | "voiceRecorded" | "voiceDenied" | "voiceUnsupported";

export interface VoiceRecorder {
  audioBlob: Blob | null;
  audioUrl: string | null;
  isRecording: boolean;
  recordSeconds: number;
  status: VoiceStatus;
  recordedDuration: string;
  toggle: () => Promise<void>;
  clear: () => void;
}

/**
 * Microphone voice notes with MediaRecorder. Audio stays in the browser as a Blob until the user
 * presses Analyse; object URLs and timers are released on clear and on unmount.
 *
 * @param onRecorded called with the "mm:ss" length once a recording is finished (for the live region).
 */
export function useVoiceRecorder(onRecorded: (duration: string) => void): VoiceRecorder {
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [status, setStatus] = useState<VoiceStatus>("voiceReady");
  const [recordedDuration, setRecordedDuration] = useState("00:00");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef(0);

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(
    () => () => {
      stopTimer();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    },
    [audioUrl],
  );

  const clear = useCallback(() => {
    stopTimer();
    if (recorderRef.current?.state === "recording") {
      try {
        recorderRef.current.stop();
      } catch {
        // Already stopping: nothing to release.
      }
    }
    setAudioUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
    setAudioBlob(null);
    setIsRecording(false);
    setRecordSeconds(0);
    setStatus("voiceReady");
  }, []);

  const toggle = useCallback(async () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("voiceUnsupported");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = PREFERRED_AUDIO_TYPES.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      startRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stopTimer();
        stream.getTracks().forEach((track) => track.stop());
        const duration = formatDuration((Date.now() - startRef.current) / 1000);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return url;
        });
        setRecordedDuration(duration);
        setIsRecording(false);
        setStatus("voiceRecorded");
        onRecorded(duration);
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      setStatus("voiceRecording");
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - startRef.current) / 1000));
      }, 500);
    } catch {
      setStatus("voiceDenied");
    }
  }, [onRecorded]);

  return { audioBlob, audioUrl, isRecording, recordSeconds, status, recordedDuration, toggle, clear };
}
