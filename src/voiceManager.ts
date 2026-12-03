// Centralized Voice, Audio, Microphone, WebSocket, and AI Request Cleanup Manager.
// Ensures zero background speech or dangling mic streams after closing forms, assistant, or navigating.

let sessionCounter = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbort: AbortController | null = null;
let activeRecognition: any = null;
let activeRecorder: MediaRecorder | null = null;
let activeStream: MediaStream | null = null;
let activeSocket: WebSocket | null = null;
let activeAudioCtx: AudioContext | null = null;
let activeRaf = 0;

export function getVoiceSessionId(): number {
  return sessionCounter;
}

export function newRequestSignal(): AbortSignal {
  if (activeAbort) {
    activeAbort.abort();
  }
  activeAbort = new AbortController();
  return activeAbort.signal;
}

export function registerRecognition(rec: any) {
  activeRecognition = rec;
}

export function registerMedia(
  stream: MediaStream | null,
  recorder: MediaRecorder | null = null,
  ctx: AudioContext | null = null,
  raf = 0
) {
  activeStream = stream;
  activeRecorder = recorder;
  activeAudioCtx = ctx;
  activeRaf = raf;
}

export function registerWebSocket(ws: WebSocket | null) {
  activeSocket = ws;
}

export function stopPlaybackOnly() {
  sessionCounter += 1;

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  if (activeAudio) {
    try {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }

  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

export function stopMicrophoneOnly() {
  if (activeRecognition) {
    try {
      activeRecognition.onend = null;
      activeRecognition.onerror = null;
      activeRecognition.onresult = null;
      activeRecognition.abort?.();
      activeRecognition.stop?.();
    } catch {
      // ignore
    }
    activeRecognition = null;
  }

  if (activeRecorder) {
    try {
      if (activeRecorder.state !== 'inactive') {
        activeRecorder.stop();
      }
    } catch {
      // ignore
    }
    activeRecorder = null;
  }

  if (activeRaf) {
    cancelAnimationFrame(activeRaf);
    activeRaf = 0;
  }

  if (activeStream) {
    try {
      activeStream.getTracks().forEach((track) => track.stop());
    } catch {
      // ignore
    }
    activeStream = null;
  }

  if (activeAudioCtx) {
    try {
      activeAudioCtx.close().catch(() => {});
    } catch {
      // ignore
    }
    activeAudioCtx = null;
  }
}

export function stopAllVoiceAndAudio() {
  stopPlaybackOnly();

  if (activeAbort) {
    try {
      activeAbort.abort();
    } catch {
      // ignore
    }
    activeAbort = null;
  }

  stopMicrophoneOnly();

  if (activeSocket) {
    try {
      activeSocket.close();
    } catch {
      // ignore
    }
    activeSocket = null;
  }
}

export function playSpeech(
  text: string,
  opts: {
    langCode: string;
    fallbackCode: string;
    rate?: number;
    onEnd?: () => void;
    onError?: (msg: string) => void;
  }
) {
  const wasBusy =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    (window.speechSynthesis.speaking || window.speechSynthesis.pending);

  stopPlaybackOnly();
  const mySession = sessionCounter;

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    opts.onError?.('Speech synthesis is not supported in this browser.');
    return;
  }

  const u = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const primary = opts.langCode.toLowerCase();
  const short = primary.split('-')[0];
  const fallback = opts.fallbackCode.toLowerCase();

  const matched =
    voices.find((v) => v.lang.toLowerCase() === primary) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(short)) ||
    voices.find((v) => v.lang.toLowerCase() === fallback) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(fallback.split('-')[0]));

  if (matched) {
    u.voice = matched;
    u.lang = matched.lang;
  } else {
    u.lang = opts.fallbackCode;
  }

  u.rate = opts.rate ?? 1;
  u.onend = () => {
    if (sessionCounter === mySession) {
      opts.onEnd?.();
    }
  };
  u.onerror = () => {
    if (sessionCounter === mySession) {
      // ignore canceled error on intentional stop
    }
  };

  if (wasBusy) {
    setTimeout(() => {
      if (sessionCounter === mySession) {
        window.speechSynthesis.speak(u);
      }
    }, 60);
  } else {
    window.speechSynthesis.speak(u);
  }
}
