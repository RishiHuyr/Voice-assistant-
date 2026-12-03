import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  AudioLines,
  Bell,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Eye,
  FileCheck2,
  FileText,
  ImagePlus,
  Info,
  Languages,
  LayoutDashboard,
  LogOut,
  Mic,
  Printer,
  RefreshCw,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  copy,
  demoProfiles,
  fieldRules,
  forms,
  labels,
  langs,
  prompts,
  quickOptions,
  type Field,
  type FormCategory,
  type Lang,
  type NavTab,
  type SavedSubmission,
  type TextScale,
  type VoicePrefs,
} from './data';
import { ColdEmailCrowdHero } from './components/ui/cold-email-crowd-hero';
import { AuthPages } from './components/AuthPages';
import { AiVoiceChat } from './components/AiVoiceChat';
import {
  apiExtractField,
  apiGetCurrentUser,
  apiLogout,
  clearSubmissionsFromFirebase,
  deleteSubmissionFromFirebase,
  fetchSubmissionsFromFirebase,
  syncSubmissionToFirebase,
  type OrvyaUser,
} from './firebase';
import {
  newRequestSignal,
  playSpeech,
  registerMedia,
  registerRecognition,
  stopAllVoiceAndAudio,
  stopMicrophoneOnly,
  stopPlaybackOnly,
} from './voiceManager';

const HISTORY_KEY = 'orvya-submissions-v1';
const PREFS_KEY = 'orvya-voice-prefs-v1';

type AppRoute = '/' | '/login' | '/signup' | '/dashboard' | '/forms' | '/activity' | '/settings';

function isProtectedPath(pathname: string): boolean {
  return (
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/forms') ||
    pathname.startsWith('/activity') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/form/')
  );
}

function normalizePath(pathname: string): string {
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/signup' ||
    isProtectedPath(pathname)
  ) {
    return pathname;
  }
  return '/';
}

const defaultPrefs: VoicePrefs = {
  autoSpeak: false,
  handsFree: false,
  confirmReadback: true,
  spokenErrors: true,
  rate: 1,
  textScale: 'normal',
  highContrast: false,
};

const monthMap: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const wordDigits: Record<string, string> = {
  zero: '0',
  oh: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
};

function loadHistory(): SavedSubmission[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as SavedSubmission[]) : [];
  } catch {
    return [];
  }
}

function loadPrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? { ...defaultPrefs, ...JSON.parse(raw) } : defaultPrefs;
  } catch {
    return defaultPrefs;
  }
}

function parseSpokenDate(raw: string): string {
  const m = raw
    .toLowerCase()
    .replace(/(\d+)(st|nd|rd|th)/g, '$1')
    .match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (m && monthMap[m[2]]) {
    return `${m[1].padStart(2, '0')}/${monthMap[m[2]]}/${m[3]}`;
  }
  return raw;
}

function replaceSpokenDigits(raw: string): string {
  return raw
    .split(/\s+/)
    .map((tok) => wordDigits[tok.toLowerCase()] ?? tok)
    .join(' ');
}

function cleanVoiceAnswer(field: Field, raw: string): string {
  const trimmed = raw.trim();
  if (field === 'email') {
    return trimmed
      .toLowerCase()
      .replace(/\s+at\s+/g, '@')
      .replace(/\s+dot\s+/g, '.')
      .replace(/\s+/g, '')
      .replace(/[.,;]+$/, '');
  }
  if (field === 'phone') {
    const converted = replaceSpokenDigits(trimmed);
    const digits = converted.replace(/[^\d+]/g, '');
    return digits || trimmed;
  }
  if (field === 'dob') {
    return parseSpokenDate(trimmed.replace(/[.]+$/, ''));
  }
  if (field === 'idNumber') {
    return replaceSpokenDigits(trimmed).replace(/\s+/g, '').replace(/[.]+$/, '');
  }
  return trimmed.replace(/[.]+$/, '');
}

function makeRefId(): string {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `ORV-2026-${n}`;
}

export default function App() {
  const [route, setRoute] = useState<string>(() => normalizePath(window.location.pathname));
  const [user, setUser] = useState<OrvyaUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authNotice, setAuthNotice] = useState('');
  const [lang, setLang] = useState<Lang>('en');
  const [pendingFormId, setPendingFormId] = useState<string | null>(null);
  const [tab, setTab] = useState<NavTab>('overview');
  const [active, setActive] = useState('');
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [value, setValue] = useState('');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [micError, setMicError] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [pendingExtract, setPendingExtract] = useState<{
    raw: string;
    value: string;
    followUp?: string;
    source?: string;
  } | null>(null);
  const [detectedLangInfo, setDetectedLangInfo] = useState<{
    primary: Lang;
    languages: Lang[];
    isMixed: boolean;
    label: string;
  } | null>(null);
  const [levels, setLevels] = useState<number[]>(() => Array(25).fill(8));
  const [complete, setComplete] = useState(false);
  const [editingSingle, setEditingSingle] = useState(false);
  const [currentRefId, setCurrentRefId] = useState('');
  const [checkedDocs, setCheckedDocs] = useState<string[]>([]);
  const [docPreviews, setDocPreviews] = useState<
    Record<string, { url: string; fileName: string; fileType: string; sizeKb: number }>
  >({});
  const [reviewingDoc, setReviewingDoc] = useState<string | null>(null);
  const [docZoom, setDocZoom] = useState(1);
  const [docRotate, setDocRotate] = useState(0);
  const [catFilter, setCatFilter] = useState<FormCategory>('all');
  const [showMoreInfo, setShowMoreInfo] = useState(true);
  const [formSearch, setFormSearch] = useState('');
  const [history, setHistory] = useState<SavedSubmission[]>(loadHistory);
  const [cloudStatus, setCloudStatus] = useState<'syncing' | 'synced' | 'offline'>('syncing');
  const [prefs, setPrefs] = useState<VoicePrefs>(loadPrefs);
  const [toast, setToast] = useState('');

  const recRef = useRef<any>(null);
  const audioCleanupRef = useRef<(() => void) | null>(null);
  const listenRef = useRef<(overrideLocale?: string) => void>(() => {});

  const t = copy[lang];
  const form = forms.find((f) => f.id === active);
  const field = form?.fields[idx];
  const title = (k: string) => t[k as keyof typeof t] as string;

  useEffect(() => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }, [history]);

  const refreshFromFirebase = useCallback(async (notify = false) => {
    setCloudStatus('syncing');
    const res = await fetchSubmissionsFromFirebase();
    if (res.ok) {
      setCloudStatus('synced');
      if (res.items.length > 0) {
        setHistory((prev) => {
          const map = new Map<string, SavedSubmission>();
          [...res.items, ...prev].forEach((item) => {
            if (!map.has(item.refId)) map.set(item.refId, item);
          });
          return Array.from(map.values())
            .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
            .slice(0, 20);
        });
      }
      if (notify) setToast('Synced with Firebase');
    } else {
      setCloudStatus('offline');
      if (notify) setToast(`Firebase sync unavailable (${res.error || 'offline'})`);
    }
  }, []);

  useEffect(() => {
    if (user) {
      refreshFromFirebase(false);
    }
  }, [user, refreshFromFirebase]);

  const navigate = useCallback((to: AppRoute | string, replace = false) => {
    stopAllVoiceAndAudio();
    const clean = normalizePath(to);
    if (window.location.pathname !== clean) {
      if (replace) window.history.replaceState({}, '', clean);
      else window.history.pushState({}, '', clean);
    }
    setRoute(clean);
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    let mounted = true;
    apiGetCurrentUser().then((me) => {
      if (!mounted) return;
      setUser(me);
      setAuthChecking(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (authChecking) return;
    if (!user && isProtectedPath(route)) {
      setAuthNotice('Please sign in to access the dashboard and forms.');
      navigate('/login', true);
    } else if (user && (route === '/login' || route === '/signup')) {
      setAuthNotice('');
      navigate('/dashboard', true);
    }
  }, [authChecking, user, route, navigate]);

  useEffect(() => {
    if (route === '/forms') setTab('forms');
    else if (route === '/activity') setTab('activity');
    else if (route === '/settings') setTab('settings');
    else if (route === '/dashboard') setTab('overview');
    else if (user && route.startsWith('/form/')) {
      const fId = route.replace('/form/', '');
      if (forms.some((f) => f.id === fId) && active !== fId) {
        setActive(fId);
      }
    }
  }, [route, user, active]);

  useEffect(() => {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  }, [prefs]);

  const handleLogout = async () => {
    stopAllVoiceAndAudio();
    await apiLogout();
    setUser(null);
    setActive('');
    setComplete(false);
    setPendingFormId(null);
    setPendingExtract(null);
    setExtracting(false);
    setHistory([]);
    localStorage.removeItem(HISTORY_KEY);
    setAuthNotice('');
    navigate('/login');
    setToast('You have been logged out.');
  };

  useEffect(() => {
    if (toast) {
      const x = setTimeout(() => setToast(''), 3400);
      return () => clearTimeout(x);
    }
  }, [toast]);

  const speak = useCallback(
    (text: string, onEnd?: () => void, langOverride?: Lang) => {
      const target = langOverride && langs[langOverride] ? langOverride : lang;
      playSpeech(text, {
        langCode: langs[target].speech,
        fallbackCode: langs[target].fallbackSpeech,
        rate: prefs.rate,
        onEnd,
        onError: (msg) => setToast(msg),
      });
    },
    [lang, prefs.rate]
  );

  const stopListening = useCallback(() => {
    recRef.current = null;
    if (audioCleanupRef.current) {
      audioCleanupRef.current();
      audioCleanupRef.current = null;
    }
    stopMicrophoneOnly();
    setListening(false);
    setInterim('');
    setLevels(Array(25).fill(8));
  }, []);

  useEffect(() => {
    return () => {
      stopAllVoiceAndAudio();
    };
  }, [active, idx, lang, route]);

  const startAudioMeter = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let raf = 0;
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const bars = Array.from({ length: 25 }, (_, i) => {
          const v = data[i % data.length] || 0;
          return Math.max(6, Math.min(34, 6 + Math.round((v / 255) * 28)));
        });
        setLevels(bars);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      registerMedia(stream, null, ctx, raf);
      audioCleanupRef.current = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((tr) => tr.stop());
        ctx.close().catch(() => {});
      };
    } catch {
      // SpeechRecognition will surface permission or device error
    }
  }, []);

  const start = (id: string, chosenLang?: Lang) => {
    if (!user) {
      setAuthNotice('Please sign in before filling out any form.');
      navigate('/login');
      return;
    }
    stopListening();
    setMicError('');
    if (chosenLang) setLang(chosenLang);
    setPendingFormId(null);
    setActive(id);
    setIdx(0);
    setAnswers({});
    setValue('');
    setCheckedDocs([]);
    setDocPreviews({});
    setCurrentRefId(makeRefId());
    setEditingSingle(false);
    setPendingExtract(null);
    setDetectedLangInfo(null);
    setExtracting(false);
    setComplete(false);
    navigate(`/form/${id}`);
  };

  const requestStartForm = (id: string) => {
    if (!user) {
      setAuthNotice('Please sign in before filling out any form.');
      navigate('/login');
      return;
    }
    setPendingFormId(id);
  };

  const openSubmission = (sub: SavedSubmission) => {
    stopListening();
    setLang(sub.lang);
    setActive(sub.id);
    setAnswers(sub.answers);
    setCheckedDocs(sub.checkedDocs || []);
    setCurrentRefId(sub.refId);
    setIdx(0);
    setValue('');
    setEditingSingle(false);
    setComplete(true);
  };

  const reset = () => {
    stopAllVoiceAndAudio();
    stopListening();
    setActive('');
    setComplete(false);
    setEditingSingle(false);
    setPendingExtract(null);
    setDetectedLangInfo(null);
    setExtracting(false);
    setIdx(0);
    setAnswers({});
    setValue('');
    setCheckedDocs([]);
    setMicError('');
    if (user && route.startsWith('/form/')) {
      navigate('/dashboard');
    }
  };

  const saveSubmission = useCallback(
    (
      formId: string,
      updatedAnswers: Record<string, string>,
      docs: string[],
      refId: string,
      status: 'completed' | 'in_progress'
    ) => {
      const entry: SavedSubmission = {
        refId,
        id: formId,
        lang,
        answers: updatedAnswers,
        checkedDocs: docs,
        at: new Date().toISOString(),
        status,
      };
      setHistory((prev) => [entry, ...prev.filter((item) => item.refId !== refId)].slice(0, 20));
      setCloudStatus('syncing');
      syncSubmissionToFirebase(entry).then((res) => {
        setCloudStatus(res.ok ? 'synced' : 'offline');
      });
    },
    [lang]
  );

  const runDemoFill = (formId = active || 'scholar') => {
    stopListening();
    const targetForm = forms.find((f) => f.id === formId) || forms[0];
    const demoAns: Record<string, string> = {};
    targetForm.fields.forEach((f) => {
      demoAns[f] = demoProfiles[lang][f];
    });
    const refId = makeRefId();
    setActive(targetForm.id);
    setAnswers(demoAns);
    setCheckedDocs(targetForm.docs[lang]);
    setCurrentRefId(refId);
    setIdx(targetForm.fields.length - 1);
    setValue('');
    setComplete(true);
    saveSubmission(targetForm.id, demoAns, targetForm.docs[lang], refId, 'completed');
    setToast(`Demo filled in ${langs[lang].label}`);
  };

  const toggleDoc = (docName: string) => {
    const nextDocs = checkedDocs.includes(docName)
      ? checkedDocs.filter((d) => d !== docName)
      : [...checkedDocs, docName];
    setCheckedDocs(nextDocs);
    if (active && complete && currentRefId) {
      saveSubmission(active, answers, nextDocs, currentRefId, 'completed');
    }
  };

  const handleDocFile = (docName: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setDocPreviews((prev) => ({
      ...prev,
      [docName]: {
        url,
        fileName: file.name,
        fileType: file.type || 'image/png',
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
      },
    }));
    if (!checkedDocs.includes(docName)) {
      toggleDoc(docName);
    }
    setDocZoom(1);
    setDocRotate(0);
    setReviewingDoc(docName);
    setToast(`${docName} attached locally`);
  };

  const failValidation = (msg: string) => {
    setToast(msg);
    if (prefs.spokenErrors) {
      speak(msg, prefs.handsFree ? () => listenRef.current() : undefined);
    }
  };

  const next = (overrideValue?: string) => {
    const rawVal = overrideValue !== undefined ? overrideValue : value;
    const cleaned = field ? cleanVoiceAnswer(field, rawVal) : rawVal.trim();
    if (!cleaned) {
      failValidation(t.required);
      return;
    }
    if (field === 'email' && !/^\S+@\S+\.\S+$/.test(cleaned)) {
      failValidation(t.invalidEmail);
      return;
    }
    if (field === 'phone' && cleaned.replace(/\D/g, '').length < 10) {
      failValidation(t.invalidPhone);
      return;
    }
    if ((field === 'name' || field === 'address') && cleaned.length < 2) {
      failValidation(t.invalidShort);
      return;
    }

    const updated = { ...answers, [field!]: cleaned };
    setAnswers(updated);
    const refId = currentRefId || makeRefId();
    if (!currentRefId) setCurrentRefId(refId);

    if (editingSingle || idx >= form!.fields.length - 1) {
      setEditingSingle(false);
      setDetectedLangInfo(null);
      setComplete(true);
      saveSubmission(active, updated, checkedDocs, refId, 'completed');
      setToast(editingSingle ? 'Updated and returned to review' : t.done);
      if (prefs.confirmReadback || prefs.handsFree) {
        speak(editingSingle ? `${cleaned} updated` : t.done);
      }
    } else {
      const nextIdx = idx + 1;
      setIdx(nextIdx);
      setDetectedLangInfo(null);
      setValue(updated[form!.fields[nextIdx]] || '');
      saveSubmission(active, updated, checkedDocs, refId, 'in_progress');
    }
  };

  const listen = async (overrideLocale?: string) => {
    if (listening && !overrideLocale) {
      stopListening();
      return;
    }
    stopPlaybackOnly();
    setMicError('');
    setInterim('');

    if (!window.isSecureContext) {
      const msg = 'Microphone requires https or http://localhost:5173/ (not a LAN IP).';
      setMicError(msg);
      setToast(msg);
      return;
    }

    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      const msg = 'Speech recognition is unavailable in this browser. Use Chrome or Edge, or type below.';
      setMicError(msg);
      setToast(msg);
      return;
    }

    await startAudioMeter();

    const targetLocale = overrideLocale || langs[lang].speech;
    const r = new SR();
    recRef.current = r;
    registerRecognition(r);
    r.lang = targetLocale;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onstart = () => setListening(true);
    r.onend = () => stopListening();
    r.onerror = (e: any) => {
      const code = e?.error || 'unknown';
      if (code === 'aborted') {
        stopListening();
        return;
      }
      if (code === 'language-not-supported' && !overrideLocale && langs[lang].fallbackSpeech) {
        stopListening();
        setToast(
          `${langs[lang].label} speech engine not installed; using ${langs[lang].fallbackSpeech} fallback.`
        );
        listen(langs[lang].fallbackSpeech);
        return;
      }
      const messages: Record<string, string> = {
        'not-allowed': 'Microphone permission denied. Allow mic access in browser settings.',
        'service-not-allowed': 'Microphone service blocked. Check browser permissions.',
        'audio-capture': 'No microphone detected. Check your audio input device.',
        'no-speech': 'No speech heard. Tap the mic and speak clearly.',
        network: 'Speech service unreachable. Check internet connection or use Chrome/Edge.',
        'language-not-supported': `${langs[lang].label} voice input is not supported in this browser.`,
      };
      const msg = messages[code] || `Microphone error (${code}). Check permission or type instead.`;
      setMicError(msg);
      setToast(msg);
      stopListening();
    };

    let handledResult = false;
    const normalizeVoiceCmd = (raw: string) =>
      raw
        .toLowerCase()
        .replace(/[.!?,।]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const isConfirmCommand = (raw: string) => {
      const norm = normalizeVoiceCmd(raw);
      if (!norm) return false;
      if (/\bconfirm(?:ed)?\b/.test(norm)) return true;
      if (/(?:कन्फर्म|कंफर्म|कनफर्म|ਕਨਫਰਮ|पुष्टि)/.test(norm)) return true;
      if (/^(?:yes|ok|okay|save|done|correct|हाँ|हां|जी|सही|होय|হ্যাঁ|ஆம்|ਹਾਂ|ਠੀਕ)$/.test(norm)) {
        return true;
      }
      const words = norm.split(' ');
      return words.length <= 3 && /\b(yes|ok|okay|save|confirm)\b/.test(norm);
    };

    const isNextCommand = (raw: string) => {
      const norm = normalizeVoiceCmd(raw);
      if (!norm) return false;
      if (isConfirmCommand(norm)) return true;
      if (/^(?:next|continue|proceed|आगे|पुढे|এগিয়ে|அடுத்தது|ਅੱਗੇ)$/.test(norm)) return true;
      return norm.split(' ').length <= 4 && /\b(next|continue|proceed)\b/.test(norm);
    };

    const triggerConfirmAndMove = (confirmedValue?: string) => {
      handledResult = true;
      r.onresult = null;
      r.onend = null;
      r.onerror = null;
      stopListening();
      if (confirmedValue !== undefined) {
        setValue(confirmedValue);
        setPendingExtract(null);
        next(confirmedValue);
      } else {
        setPendingExtract(null);
        next();
      }
    };

    r.onresult = (e: any) => {
      if (handledResult) return;
      let finalTxt = '';
      let interimTxt = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const txt = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalTxt += txt;
        else interimTxt += txt;
      }
      setInterim(interimTxt);

      if (interimTxt.trim()) {
        const interimNorm = normalizeVoiceCmd(interimTxt);
        const hasConfirmWord =
          /\bconfirm(?:ed)?\b/.test(interimNorm) || /(?:कन्फर्म|कंफर्म|कनफर्म|ਕਨਫਰਮ)/.test(interimNorm);
        if (pendingExtract?.value && hasConfirmWord) {
          triggerConfirmAndMove(pendingExtract.value);
          return;
        }
        if (!pendingExtract?.value && value.trim() && hasConfirmWord) {
          triggerConfirmAndMove();
          return;
        }
      }

      if (finalTxt.trim()) {
        const spoken = finalTxt.trim();
        const cmd = normalizeVoiceCmd(spoken);
        setInterim('');

        if (pendingExtract?.value && isConfirmCommand(spoken)) {
          triggerConfirmAndMove(pendingExtract.value);
          return;
        }
        if (['repeat', 'listen', 'again', 'दोहराएँ', 'दुबारा'].includes(cmd) && field) {
          speak(prompts[lang][field], prefs.handsFree ? () => listenRef.current() : undefined);
          return;
        }
        if (['clear', 'reset', 'साफ़'].includes(cmd)) {
          setValue('');
          setPendingExtract(null);
          if (prefs.handsFree) listenRef.current();
          return;
        }
        if (['back', 'previous', 'पीछे', 'ਪਿੱਛੇ'].includes(cmd) && idx > 0) {
          setPendingExtract(null);
          setIdx(idx - 1);
          setValue(answers[form!.fields[idx - 1]] || '');
          return;
        }
        if (value.trim() && isNextCommand(spoken)) {
          triggerConfirmAndMove();
          return;
        }

        if (!field) return;
        setExtracting(true);
        setPendingExtract(null);
        const signal = newRequestSignal();
        apiExtractField(
          {
            transcript: spoken,
            field,
            fieldLabel: t[labels[field] as keyof typeof t],
            fieldHint: fieldRules[field].hint[lang],
            fieldRule: fieldRules[field].rule[lang],
            lang,
            formTitle: form ? title(form.titleKey) : '',
          },
          signal
        ).then((res) => {
          setExtracting(false);
          if (signal.aborted) return;

          const detectedPrimary = (
            res.detectedLanguage && res.detectedLanguage in langs ? res.detectedLanguage : lang
          ) as Lang;
          const detectedList = (res.detectedLanguages || [detectedPrimary]).filter(
            (c): c is Lang => c in langs
          );
          if (res.detectionLabel || res.isMixed || detectedPrimary !== lang) {
            setDetectedLangInfo({
              primary: detectedPrimary,
              languages: detectedList.length ? detectedList : [detectedPrimary],
              isMixed: Boolean(res.isMixed || detectedList.length > 1),
              label: res.detectionLabel || langs[detectedPrimary].label,
            });
          } else {
            setDetectedLangInfo(null);
          }

          if (res.status === 'extracted' && res.extractedValue) {
            setValue(res.extractedValue);
            setPendingExtract(null);
            const crossLangNote =
              res.isMixed || detectedPrimary !== lang
                ? `AI detected ${res.detectionLabel || langs[detectedPrimary].label} · `
                : '';
            setToast(`${crossLangNote}Filled: ${res.extractedValue}`);
            if (prefs.handsFree) {
              speak(`${res.extractedValue}. Say confirm to continue, or speak again.`, () => {
                listenRef.current();
              });
            } else if (prefs.confirmReadback) {
              speak(res.extractedValue);
            }
          } else {
            const followUp =
              res.followUpQuestion || 'Could you please repeat that detail more clearly?';
            setPendingExtract({
              raw: spoken,
              value: '',
              followUp,
              source: res.source,
            });
            speak(followUp, prefs.handsFree ? () => listenRef.current() : undefined, detectedPrimary);
          }
        });
      }
    };

    try {
      r.start();
    } catch {
      const msg = 'Could not start microphone. Please try again.';
      setMicError(msg);
      setToast(msg);
      stopListening();
    }
  };

  listenRef.current = listen;

  useEffect(() => {
    if (active && !complete && field && (prefs.autoSpeak || prefs.handsFree)) {
      speak(prompts[lang][field], prefs.handsFree ? () => listenRef.current() : undefined);
    }
  }, [active, complete, field, lang, prefs.autoSpeak, prefs.handsFree, speak]);

  const buildSummaryText = () => {
    if (!form) return '';
    const lines = [
      `Orvya — ${title(form.titleKey)}`,
      `${t.refId}: ${currentRefId || 'ORV-2026-DEMO'}`,
      `${t.voiceLang}: ${langs[lang].label}`,
      `${t.submittedOn}: ${new Date().toLocaleString()}`,
      '',
      ...form.fields.map((f) => `${t[labels[f] as keyof typeof t]}: ${answers[f] || '—'}`),
      '',
      `${t.reqDocs}:`,
      ...form.docs[lang].map((d) => `[${checkedDocs.includes(d) ? 'x' : ' '}] ${d}`),
    ];
    return lines.join('\n');
  };

  const readSummaryAloud = () => {
    if (!form) return;
    const spoken = form.fields
      .map((f) => `${t[labels[f] as keyof typeof t]}: ${answers[f] || 'not provided'}`)
      .join('. ');
    speak(`${title(form.titleKey)}. ${spoken}`);
  };

  const downloadSummary = () => {
    const text = buildSummaryText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentRefId || 'orvya-application'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setToast('Summary downloaded');
  };

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildSummaryText());
      setToast('Application summary copied to clipboard');
    } catch {
      setToast('Could not copy automatically');
    }
  };

  const completedCount = useMemo(
    () => history.filter((h) => h.status === 'completed').length,
    [history]
  );

  const filteredForms = useMemo(() => {
    const q = formSearch.trim().toLowerCase();
    return forms.filter((f) => {
      const catOk = catFilter === 'all' || f.categoryGroup === catFilter;
      const qOk =
        !q ||
        title(f.titleKey).toLowerCase().includes(q) ||
        title(f.descKey).toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [formSearch, catFilter, lang]);

  const appClasses = [
    'app',
    `scale-${prefs.textScale}`,
    prefs.highContrast ? 'high-contrast' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (authChecking) {
    return (
      <div className="authloading">
        <div className="brandmark">
          <AudioLines size={22} />
        </div>
        <span>Verifying session…</span>
      </div>
    );
  }

  if (route === '/login' || route === '/signup' || (!user && isProtectedPath(route))) {
    const authMode = route === '/signup' ? 'signup' : 'login';
    return (
      <AuthPages
        mode={authMode}
        redirectNotice={authNotice}
        onSwitchMode={(m) => {
          setAuthNotice('');
          navigate(m === 'login' ? '/login' : '/signup');
        }}
        onBackHome={() => {
          setAuthNotice('');
          navigate('/');
        }}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          setAuthNotice('');
          navigate('/dashboard');
          setToast(`Welcome, ${loggedInUser.name}!`);
        }}
      />
    );
  }

  if (route === '/') {
    const requireAuthThen = (targetRoute: AppRoute, action?: () => void) => {
      if (!user) {
        setAuthNotice('Please sign in to access your workspace and forms.');
        navigate('/login');
        return;
      }
      navigate(targetRoute);
      action?.();
    };

    return (
      <ColdEmailCrowdHero
        brand="Orvya"
        subtitle={t.sub}
        startLabel={t.start}
        demoLabel={t.demoFill}
        userName={user?.name}
        onOpenLogin={() => {
          if (user) navigate('/dashboard');
          else navigate('/login');
        }}
        onOpenWorkspace={() => requireAuthThen('/dashboard')}
        onStartForm={() => requireAuthThen('/forms', () => setTab('forms'))}
        onOpenVoice={() => requireAuthThen('/settings', () => setTab('settings'))}
        onSelectLang={(chosen) => {
          setLang(chosen);
          requireAuthThen('/forms', () => {
            setTab('forms');
            setToast(`Language set to ${langs[chosen].label}`);
          });
        }}
        onDemoFill={() => requireAuthThen('/dashboard', () => runDemoFill('scholar'))}
      />
    );
  }

  return (
    <div className={appClasses}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brandmark">
            <AudioLines size={21} />
          </div>
          <span>orvya</span>
          <small>ACCESS FOR EVERYONE</small>
        </div>
        <div className="navlabel">WORKSPACE</div>
        <button
          className={'nav ' + (!active && tab === 'overview' ? 'active' : '')}
          onClick={() => {
            reset();
            setTab('overview');
            navigate('/dashboard');
          }}
        >
          <LayoutDashboard size={18} />
          {t.overview}
        </button>
        <button
          className={'nav ' + (!active && tab === 'forms' ? 'active' : '')}
          onClick={() => {
            reset();
            setTab('forms');
            navigate('/forms');
          }}
        >
          <FileText size={18} />
          {t.myForms}
          <span className="navcount">{forms.length}</span>
        </button>
        <button
          className={'nav ' + (!active && tab === 'activity' ? 'active' : '')}
          onClick={() => {
            reset();
            setTab('activity');
            navigate('/activity');
          }}
        >
          <Clock3 size={18} />
          {t.history}
          {history.length > 0 && <span className="navcount">{history.length}</span>}
        </button>

        <div className="sidebottom">
          <div className="privacy">
            <ShieldCheck size={18} />
            <div>
              <b>Privacy-first</b>
              <span>{t.privacy}</span>
            </div>
          </div>
          <button
            className={'nav ' + (!active && tab === 'settings' ? 'active' : '')}
            onClick={() => {
              reset();
              setTab('settings');
              navigate('/settings');
            }}
          >
            <Settings size={18} />
            {t.settings}
          </button>
          <div className="profile">
            <div className="avatar">{(user?.name || 'U')[0].toUpperCase()}</div>
            <div>
              <b>{user?.name || 'User'}</b>
              <span>{user?.email || 'Authenticated'}</span>
            </div>
            <button
              type="button"
              className="logouticon"
              onClick={handleLogout}
              title="Logout"
              aria-label="Logout"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <main>
        <header>
          <div className="crumb">
            Workspace <span>/</span>{' '}
            {active
              ? title(form!.titleKey)
              : tab === 'overview'
                ? t.overview
                : tab === 'forms'
                  ? t.myForms
                  : tab === 'activity'
                    ? t.history
                    : t.settings}
          </div>
          <div className="headright">
            <span
              className={'cloudpill ' + cloudStatus}
              title="Firebase Realtime Database status"
            >
              {cloudStatus === 'offline' ? <CloudOff size={14} /> : <Cloud size={14} />}
              {cloudStatus === 'syncing'
                ? 'Syncing…'
                : cloudStatus === 'synced'
                  ? 'Firebase Synced'
                  : 'Local Only'}
            </span>
            <button
              type="button"
              className="pillbtn"
              onClick={() => {
                reset();
                navigate('/');
              }}
            >
              Landing
            </button>
            <button
              type="button"
              className="pillbtn logoutbtn"
              onClick={handleLogout}
            >
              <LogOut size={13} /> Logout
            </button>
            <div className="lang">
              <Languages size={16} />
              <select
                aria-label="Language"
                value={lang}
                onChange={(e) => {
                  setLang(e.target.value as Lang);
                  setToast('Language changed');
                }}
              >
                {Object.entries(langs).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="iconbtn"
              aria-label="Help"
              onClick={() =>
                setToast(
                  'Tap the mic to speak, say "confirm" or "repeat", or enable Hands-Free Auto-Pilot.'
                )
              }
            >
              <CircleHelp size={18} />
            </button>
            <button
              className="iconbtn"
              aria-label="Notifications"
              onClick={() =>
                setToast(
                  history.length
                    ? `${history.length} saved application(s) in this browser.`
                    : 'You are all caught up'
                )
              }
            >
              <Bell size={18} />
            </button>
          </div>
        </header>

        {!active ? (
          tab === 'overview' ? (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="eyebrow">
                    <Sparkles size={14} /> VOICE-POWERED ACCESSIBILITY
                  </div>
                  <h1>{t.headline}</h1>
                  <p>{t.sub}</p>
                  <div className="heroactions">
                    <button
                      className="primary"
                      onClick={() => {
                        setTab('forms');
                      }}
                    >
                      {t.start}
                      <ChevronRight size={17} />
                    </button>
                    <button className="secondary" onClick={() => runDemoFill('scholar')}>
                      <Wand2 size={15} />
                      {t.demoFill}
                    </button>
                  </div>
                  <div className="trust">
                    <ShieldCheck size={15} /> {t.privacy}
                  </div>
                </div>
                <div className="hero-art">
                  <div className="orb">
                    <div className="orbcore">
                      <AudioLines size={45} />
                    </div>
                    <span className="ring r1" />
                    <span className="ring r2" />
                    <span className="ring r3" />
                  </div>
                  <div className="floatcard">
                    <span className="green-dot" /> Voice assistant <b>Ready</b>
                  </div>
                  <div className="floatmini">
                    ✦ <span>{Object.keys(langs).length} languages supported</span>
                  </div>
                </div>
              </section>

              <section className="stats">
                <div>
                  <span className="staticon purple">
                    <FileText size={17} />
                  </span>
                  <div>
                    <b>0{forms.length}</b>
                    <span>Available templates</span>
                  </div>
                </div>
                <div>
                  <span className="staticon green">
                    <Check size={17} />
                  </span>
                  <div>
                    <b>{String(completedCount).padStart(2, '0')}</b>
                    <span>{t.complete}</span>
                  </div>
                </div>
                <div>
                  <span className="staticon blue">
                    <Clock3 size={17} />
                  </span>
                  <div>
                    <b>
                      4.2 <small>min</small>
                    </b>
                    <span>{t.minutes}</span>
                  </div>
                </div>
                <div className="statnote">
                  <ShieldCheck size={17} /> No account needed for this demo
                </div>
              </section>

              <section className="sectionhead">
                <div>
                  <div className="eyebrow muted">GET STARTED</div>
                  <h2>{t.templates}</h2>
                  <p>Select a guided application to begin.</p>
                </div>
                <button className="textbtn" onClick={() => setTab('forms')}>
                  {t.all}
                  <ArrowUpRight size={15} />
                </button>
              </section>

              <div className="catpills">
                {(['all', 'education', 'finance', 'citizen'] as FormCategory[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={'catpill ' + (catFilter === c ? 'active' : '')}
                    onClick={() => setCatFilter(c)}
                  >
                    {c === 'all' ? 'All forms' : c === 'education' ? 'Education' : c === 'finance' ? 'Finance & Banking' : 'Citizen Services'}
                  </button>
                ))}
              </div>

              <section className="templates">
                {filteredForms.map((f, i) => (
                  <article
                    className="template"
                    key={f.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => requestStartForm(f.id)}
                  >
                    <div className={'templateicon ti' + (i % 3)}>{f.icon}</div>
                    <div className="tag">{f.tag}</div>
                    <h3>{title(f.titleKey)}</h3>
                    <p>{title(f.descKey)}</p>
                    <div className="templatefoot">
                      <span>
                        <Clock3 size={14} />
                        {f.time} · {f.fields.length} steps
                      </span>
                      <button
                        aria-label={'Start ' + title(f.titleKey)}
                        onClick={(e) => {
                          e.stopPropagation();
                          requestStartForm(f.id);
                        }}
                      >
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  </article>
                ))}
              </section>

              <section className="bottomrow">
                <div className="activity">
                  <div className="sectionhead compact">
                    <div>
                      <h2>{t.recent}</h2>
                      <p>Your progress at a glance.</p>
                    </div>
                    <span className="live">● LIVE</span>
                  </div>
                  {history.length === 0 ? (
                    <div className="emptyactivity">
                      <div className="emptyicon">
                        <Clock3 size={20} />
                      </div>
                      <div>
                        <b>No recent applications</b>
                        <span>Your completed forms will appear here.</span>
                      </div>
                    </div>
                  ) : (
                    <div className="activitylist">
                      {history.slice(0, 3).map((item) => {
                        const fDef = forms.find((f) => f.id === item.id);
                        return (
                          <div className="activityitem" key={item.refId}>
                            <div>
                              <b>{fDef ? title(fDef.titleKey) : item.id}</b>
                              <span>
                                {item.refId} ·{' '}
                                {new Date(item.at).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <button className="pillbtn" onClick={() => openSubmission(item)}>
                              View
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="tip">
                  <div className="tipicon">
                    <Volume2 size={19} />
                  </div>
                  <div>
                    <span>QUICK TIP</span>
                    <b>Hands-free, at your pace.</b>
                    <p>
                      Enable Hands-Free Auto-Pilot in any form to hear each question, answer by voice, and confirm without touching the screen.
                    </p>
                  </div>
                </div>
              </section>
            </>
          ) : tab === 'forms' ? (
            <section className="panelpage">
              <div className="sectionhead">
                <div>
                  <div className="eyebrow muted">TEMPLATES & RULES</div>
                  <h2>{t.myForms}</h2>
                  <p>Explore guided forms, eligibility criteria, and required documents.</p>
                </div>
                <div className="searchbox">
                  <Search size={15} />
                  <input
                    value={formSearch}
                    onChange={(e) => setFormSearch(e.target.value)}
                    placeholder="Search forms…"
                  />
                </div>
              </div>
              <div className="catpills">
                {(['all', 'education', 'finance', 'citizen'] as FormCategory[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={'catpill ' + (catFilter === c ? 'active' : '')}
                    onClick={() => setCatFilter(c)}
                  >
                    {c === 'all' ? 'All forms' : c === 'education' ? 'Education' : c === 'finance' ? 'Finance & Banking' : 'Citizen Services'}
                  </button>
                ))}
              </div>
              <div className="formcards">
                {filteredForms.map((f, i) => (
                  <article className="formdetailcard" key={f.id}>
                    <div className="formdetailtop">
                      <div className={'templateicon ti' + (i % 3)}>{f.icon}</div>
                      <div>
                        <span className="tag">{f.tag}</span>
                        <h3>{title(f.titleKey)}</h3>
                        <p>{title(f.descKey)}</p>
                      </div>
                    </div>
                    <div className="formmeta">
                      <div>
                        <b>{t.eligibility}</b>
                        <p>{f.eligibility[lang]}</p>
                      </div>
                      <div>
                        <b>{t.reqDocs}</b>
                        <div className="docchips">
                          {f.docs[lang].map((d) => (
                            <span key={d}>{d}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="templatefoot">
                      <span>
                        <Clock3 size={14} /> {f.time} · {f.fields.length} steps
                      </span>
                      <div className="historyactions">
                        <button className="secondary" onClick={() => runDemoFill(f.id)}>
                          <Wand2 size={14} /> {t.demoFill}
                        </button>
                        <button className="primary" onClick={() => requestStartForm(f.id)}>
                          {t.start} <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : tab === 'activity' ? (
            <section className="panelpage">
              <div className="sectionhead">
                <div>
                  <div className="eyebrow muted">LOCAL STORAGE</div>
                  <h2>{t.history}</h2>
                  <p>Saved applications on this device.</p>
                </div>
                <div className="historyactions">
                  <button
                    className="secondary"
                    onClick={() => refreshFromFirebase(true)}
                  >
                    <RefreshCw size={14} /> Sync Firebase
                  </button>
                  {history.length > 0 && (
                    <button
                      className="secondary"
                      onClick={() => {
                        setHistory([]);
                        clearSubmissionsFromFirebase();
                        setToast('Saved history cleared');
                      }}
                    >
                      <Trash2 size={15} /> {t.clearData}
                    </button>
                  )}
                </div>
              </div>
              {history.length === 0 ? (
                <div className="emptybox">
                  <Clock3 size={28} />
                  <b>No saved applications yet</b>
                  <p>Start any form from Overview to see your saved progress and completed summaries here.</p>
                </div>
              ) : (
                <div className="historytable">
                  {history.map((item) => {
                    const fDef = forms.find((f) => f.id === item.id);
                    return (
                      <div className="historyrow" key={item.refId}>
                        <div>
                          <div className="historytitle">
                            <b>{fDef ? title(fDef.titleKey) : item.id}</b>
                            <span className={'statuspill ' + item.status}>
                              {item.status === 'completed' ? t.complete : t.inProgress}
                            </span>
                          </div>
                          <small>
                            {item.refId} · {langs[item.lang].label} · {new Date(item.at).toLocaleString()}
                          </small>
                        </div>
                        <div className="historyactions">
                          <button className="secondary" onClick={() => openSubmission(item)}>
                            {t.review}
                          </button>
                          <button
                            className="iconbtn"
                            aria-label="Delete"
                            onClick={() => {
                              setHistory((prev) => prev.filter((x) => x.refId !== item.refId));
                              deleteSubmissionFromFirebase(item.refId);
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          ) : (
            <section className="panelpage">
              <div className="sectionhead">
                <div>
                  <div className="eyebrow muted">ACCESSIBILITY</div>
                  <h2>{t.voiceSettings}</h2>
                  <p>Customize how Orvya speaks, reads back answers, and adapts for small screens.</p>
                </div>
              </div>
              <div className="settingsgrid">
                <label className="settingrow">
                  <div>
                    <b>{t.handsFreeLabel}</b>
                    <span>Reads question, opens mic automatically, and asks to say "confirm" to continue.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.handsFree}
                    onChange={(e) => setPrefs((p) => ({ ...p, handsFree: e.target.checked }))}
                  />
                </label>
                <label className="settingrow">
                  <div>
                    <b>{t.autoSpeakLabel}</b>
                    <span>Automatically reads each question when you move to a new step.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.autoSpeak}
                    onChange={(e) => setPrefs((p) => ({ ...p, autoSpeak: e.target.checked }))}
                  />
                </label>
                <label className="settingrow">
                  <div>
                    <b>{t.confirmReadbackLabel}</b>
                    <span>Repeats your spoken answer aloud so you can verify it without looking.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.confirmReadback}
                    onChange={(e) => setPrefs((p) => ({ ...p, confirmReadback: e.target.checked }))}
                  />
                </label>
                <label className="settingrow">
                  <div>
                    <b>{t.spokenErrorsLabel}</b>
                    <span>Speaks a helpful explanation if a required or invalid field needs fixing.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.spokenErrors}
                    onChange={(e) => setPrefs((p) => ({ ...p, spokenErrors: e.target.checked }))}
                  />
                </label>
                <div className="settingrow">
                  <div>
                    <b>{t.speechRateLabel}</b>
                    <span>Adjust how fast questions and summaries are read aloud.</span>
                  </div>
                  <div className="ratebtns">
                    {[0.85, 1, 1.15].map((r) => (
                      <button
                        key={r}
                        type="button"
                        className={prefs.rate === r ? 'active' : ''}
                        onClick={() => setPrefs((p) => ({ ...p, rate: r }))}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                </div>
                <div className="settingrow">
                  <div>
                    <b>{t.textScaleLabel}</b>
                    <span>Increase text and button sizes for easier reading on basic phones.</span>
                  </div>
                  <div className="ratebtns">
                    {(['normal', 'large', 'xlarge'] as TextScale[]).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        className={prefs.textScale === sc ? 'active' : ''}
                        onClick={() => setPrefs((p) => ({ ...p, textScale: sc }))}
                      >
                        {sc === 'normal' ? 'Normal' : sc === 'large' ? 'Large' : 'XL'}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="settingrow">
                  <div>
                    <b>{t.highContrastLabel}</b>
                    <span>Boosts border and text contrast for low-vision accessibility.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.highContrast}
                    onChange={(e) => setPrefs((p) => ({ ...p, highContrast: e.target.checked }))}
                  />
                </label>
              </div>
            </section>
          )
        ) : (
          <section className="wizard">
            <div className="wizardtop">
              <button className="backlink" onClick={reset}>
                <ChevronLeft size={16} />
                {t.home}
              </button>
              <div className="wizardtopright">
                {!complete && (
                  <button
                    type="button"
                    className="pillbtn"
                    onClick={() => runDemoFill(form!.id)}
                    title={t.demoFill}
                  >
                    <Wand2 size={13} /> {t.demoFill}
                  </button>
                )}
                <span className="stepbadge">
                  {complete ? 'REVIEW' : `${t.step} ${idx + 1} ${t.of} ${form!.fields.length}`}
                </span>
              </div>
            </div>

            <div className="wizardcard">
              <div className="wicon">
                <AudioLines size={25} />
              </div>
              <div className="eyebrow muted">{title(form!.titleKey).toUpperCase()}</div>

              {complete ? (
                <>
                  <h1>{t.done}</h1>
                  <p>{t.finishMsg}</p>

                  <div className="summaryactions">
                    <button type="button" className="secondary" onClick={readSummaryAloud}>
                      <Volume2 size={15} /> {t.readSummary}
                    </button>
                    <button type="button" className="secondary" onClick={copySummary}>
                      <Copy size={15} /> {t.copySummary}
                    </button>
                    <button type="button" className="secondary" onClick={downloadSummary}>
                      <Download size={15} /> {t.downloadTxt}
                    </button>
                    <button type="button" className="secondary" onClick={() => window.print()}>
                      <Printer size={15} /> {t.printSummary}
                    </button>
                  </div>

                  <div className="reviewlist">
                    {form!.fields.map((f) => (
                      <div className="reviewrow" key={f}>
                        <span>{t[labels[f] as keyof typeof t]}</span>
                        <b>{answers[f] || '—'}</b>
                        <button
                          onClick={() => {
                            setIdx(form!.fields.indexOf(f));
                            setValue(answers[f] || '');
                            setEditingSingle(true);
                            setComplete(false);
                          }}
                        >
                          {t.edit}
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="moreinfo">
                    <div className="moreinfohead">
                      <Info size={16} />
                      <b>{t.moreInfo}</b>
                    </div>
                    <div className="infogrid">
                      <div>
                        <span>{t.refId}</span>
                        <b>{currentRefId || 'ORV-2026-DEMO'}</b>
                      </div>
                      <div>
                        <span>{t.voiceLang}</span>
                        <b>{langs[lang].label}</b>
                      </div>
                      <div>
                        <span>{t.submittedOn}</span>
                        <b>{new Date().toLocaleDateString()}</b>
                      </div>
                      <div>
                        <span>{t.eligibility}</span>
                        <b>{form!.eligibility[lang]}</b>
                      </div>
                    </div>

                    <div className="docschecklist">
                      <div className="docstitle">
                        <FileCheck2 size={15} />
                        <span>
                          {t.reqDocs} ({checkedDocs.length}/{form!.docs[lang].length})
                        </span>
                      </div>
                      <div className="docprogress">
                        <span
                          style={{
                            width: `${(checkedDocs.length / form!.docs[lang].length) * 100}%`,
                          }}
                        />
                      </div>
                      <div className="docsgrid">
                        {form!.docs[lang].map((doc) => {
                          const checked = checkedDocs.includes(doc);
                          const preview = docPreviews[doc];
                          return (
                            <div className={'doccard ' + (checked ? 'checked' : '')} key={doc}>
                              <button
                                type="button"
                                className={'doccheck ' + (checked ? 'checked' : '')}
                                onClick={() => toggleDoc(doc)}
                              >
                                <CheckSquare size={15} />
                                <span>{doc}</span>
                              </button>
                              <div className="docattachrow">
                                <label className="docupload">
                                  <ImagePlus size={13} />
                                  <span>{preview ? t.attached : t.attachDoc}</span>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    hidden
                                    onChange={(e) => handleDocFile(doc, e)}
                                  />
                                </label>
                                {preview && (
                                  <button
                                    type="button"
                                    className="docreviewbtn"
                                    onClick={() => {
                                      setDocZoom(1);
                                      setDocRotate(0);
                                      setReviewingDoc(doc);
                                    }}
                                  >
                                    <Eye size={13} />
                                    {t.reviewDoc}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <button className="primary" onClick={reset}>
                    {t.home}
                    <ChevronRight size={17} />
                  </button>
                </>
              ) : (
                <>
                  <div className="stepdots">
                    {form!.fields.map((f, i) => {
                      const doneStep = Boolean(answers[f]);
                      return (
                        <button
                          key={f}
                          type="button"
                          className={
                            'stepdot ' +
                            (i === idx ? 'current' : doneStep ? 'done' : '')
                          }
                          onClick={() => {
                            if (doneStep || i <= idx) {
                              setIdx(i);
                              setValue(answers[f] || '');
                            }
                          }}
                          title={t[labels[f] as keyof typeof t]}
                        >
                          {doneStep ? <Check size={11} /> : i + 1}
                        </button>
                      );
                    })}
                  </div>
                  <div className="progress">
                    <span style={{ width: `${(idx / form!.fields.length) * 100}%` }} />
                  </div>
                  <h1>{prompts[lang][field!]}</h1>
                  <p>{t.hint}</p>

                  <div className="voicebar">
                    <button
                      type="button"
                      className={'listen ' + (listening ? 'listening' : '')}
                      onClick={() => speak(prompts[lang][field!])}
                    >
                      <Volume2 size={17} />
                      {t.listen}
                    </button>
                    <button
                      type="button"
                      className={'autochip ' + (prefs.autoSpeak ? 'on' : '')}
                      onClick={() => setPrefs((p) => ({ ...p, autoSpeak: !p.autoSpeak }))}
                    >
                      Auto-speak: {prefs.autoSpeak ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      className={'autochip ' + (prefs.handsFree ? 'on' : '')}
                      onClick={() =>
                        setPrefs((p) => ({
                          ...p,
                          handsFree: !p.handsFree,
                          autoSpeak: !p.handsFree ? true : p.autoSpeak,
                        }))
                      }
                    >
                      Hands-Free: {prefs.handsFree ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <button type="button" className={'mic ' + (listening ? 'listening' : '')} onClick={() => listen()}>
                    <span
                      className="miccircle"
                      style={
                        listening
                          ? { transform: `scale(${1 + (Math.max(...levels) - 6) / 140})` }
                          : undefined
                      }
                    >
                      {listening ? <Square size={20} /> : <Mic size={24} />}
                    </span>
                    <b>{listening ? t.listening : t.speak}</b>
                    <small>{listening ? t.speakNow : `${langs[lang].label} · Microphone`}</small>
                    {interim && <div className="interim">“{interim}”</div>}
                    <div className="wave">
                      {levels.map((h, i) => (
                        <i key={i} style={{ height: `${listening ? h : 8 + ((i * 17) % 19)}px` }} />
                      ))}
                    </div>
                  </button>

                  {micError && (
                    <div className="micerror" role="alert">
                      <AlertCircle size={15} />
                      <span>{micError}</span>
                      <button type="button" onClick={() => setMicError('')} aria-label="Dismiss error">
                        <X size={13} />
                      </button>
                    </div>
                  )}

                  {extracting && (
                    <div className="extractcard loading">
                      <Sparkles size={15} />
                      <span>Extracting key information with AI…</span>
                    </div>
                  )}

                  {detectedLangInfo &&
                    !extracting &&
                    (detectedLangInfo.isMixed || detectedLangInfo.primary !== lang) && (
                      <div className="langdetectpill" role="status">
                        <Sparkles size={13} />
                        <span>
                          AI detected: <b>{detectedLangInfo.label}</b>
                        </span>
                        {detectedLangInfo.primary !== lang && (
                          <button
                            type="button"
                            onClick={() => {
                              setLang(detectedLangInfo.primary);
                              setToast(`Language switched to ${langs[detectedLangInfo.primary].label}`);
                            }}
                          >
                            Switch UI to {langs[detectedLangInfo.primary].label}
                          </button>
                        )}
                      </div>
                    )}

                  {pendingExtract && !extracting && (
                    <div className={'extractcard ' + (pendingExtract.value ? 'ready' : 'ambiguous')}>
                      <div className="extractmeta">
                        <small>Heard: “{pendingExtract.raw}”</small>
                        {pendingExtract.value ? (
                          <b>Extracted value: {pendingExtract.value}</b>
                        ) : (
                          <b>{pendingExtract.followUp}</b>
                        )}
                      </div>
                      <div className="extractactions">
                        {pendingExtract.value && (
                          <button
                            type="button"
                            className="primary"
                            onClick={() => {
                              setValue(pendingExtract.value);
                              setPendingExtract(null);
                              setToast('Confirmed and filled');
                            }}
                          >
                            <Check size={14} /> Confirm & Fill
                          </button>
                        )}
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => {
                            setPendingExtract(null);
                            listen();
                          }}
                        >
                          <Mic size={14} /> Speak again
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="inputrow">
                    <input
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      placeholder={t.type}
                      type={field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'}
                      onKeyDown={(e) => e.key === 'Enter' && next()}
                    />
                    {value.trim() && (
                      <button
                        type="button"
                        className="hearbtn"
                        onClick={() => speak(value)}
                        title={t.readBack}
                      >
                        <Volume2 size={15} />
                        {t.readBack}
                      </button>
                    )}
                  </div>

                  {field && quickOptions[field] && (
                    <div className="quickopts">
                      <span>{t.quickTap}:</span>
                      <div className="quickchips">
                        {quickOptions[field]!.map((opt) => (
                          <button
                            type="button"
                            key={opt}
                            className={'quickchip ' + (value === opt ? 'selected' : '')}
                            onClick={() => {
                              setValue(opt);
                              if (prefs.confirmReadback) speak(opt);
                            }}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="stepinfo">
                    <button
                      type="button"
                      className="stepinfotoggle"
                      onClick={() => setShowMoreInfo((s) => !s)}
                    >
                      <Info size={14} />
                      <span>{t.rulesHint}</span>
                      <ChevronDown size={14} className={showMoreInfo ? 'rot' : ''} />
                    </button>
                    {showMoreInfo && field && (
                      <div className="stepinfobody">
                        <p>{fieldRules[field].hint[lang]}</p>
                        <div className="stepmetatags">
                          <span>Rule: {fieldRules[field].rule[lang]}</span>
                          <span>Example: {fieldRules[field].example}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="wizardactions stickybar">
                    <button
                      className="secondary"
                      disabled={!editingSingle && idx === 0}
                      onClick={() => {
                        if (editingSingle) {
                          setEditingSingle(false);
                          setComplete(true);
                          return;
                        }
                        setIdx(idx - 1);
                        setValue(answers[form!.fields[idx - 1]] || '');
                      }}
                    >
                      <ChevronLeft size={16} />
                      {editingSingle ? t.review : t.back}
                    </button>
                    <button className="primary" onClick={() => next()}>
                      {editingSingle ? 'Save & return to review' : idx === form!.fields.length - 1 ? t.review : t.next}
                      <ChevronRight size={17} />
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="wizardfoot">
              <ShieldCheck size={15} />
              {t.saved}
            </div>
          </section>
        )}

        <footer>
          <span>© 2026 Orvya</span>
          <span>
            Built for digital inclusion <span className="footdot">●</span> Made with care
          </span>
        </footer>
      </main>

      {pendingFormId && (
        <div className="docmodalbackdrop" onClick={() => setPendingFormId(null)}>
          <div className="langmodal" onClick={(e) => e.stopPropagation()}>
            <div className="docmodalhead">
              <div>
                <b>Choose your preferred language</b>
                <span>Questions and voice guidance will use this language.</span>
              </div>
              <button
                type="button"
                className="iconbtn"
                onClick={() => setPendingFormId(null)}
                aria-label="Close language picker"
              >
                <X size={16} />
              </button>
            </div>
            <div className="langgrid">
              {(Object.entries(langs) as [Lang, { label: string }][]).map(([code, info]) => (
                <button
                  key={code}
                  type="button"
                  className={'langchoice ' + (lang === code ? 'active' : '')}
                  onClick={() => start(pendingFormId, code)}
                >
                  <Languages size={18} />
                  <b>{info.label}</b>
                  <span>{code.toUpperCase()}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {reviewingDoc && docPreviews[reviewingDoc] && (
        <div className="docmodalbackdrop" onClick={() => setReviewingDoc(null)}>
          <div className="docmodal" onClick={(e) => e.stopPropagation()}>
            <div className="docmodalhead">
              <div>
                <b>{reviewingDoc}</b>
                <span>
                  {docPreviews[reviewingDoc].fileName} · {docPreviews[reviewingDoc].sizeKb} KB
                </span>
              </div>
              <button
                type="button"
                className="iconbtn"
                onClick={() => setReviewingDoc(null)}
                aria-label="Close document preview"
              >
                <X size={16} />
              </button>
            </div>

            <div className="docmodalbody">
              {docPreviews[reviewingDoc].fileType.includes('pdf') ? (
                <iframe
                  src={docPreviews[reviewingDoc].url}
                  title={reviewingDoc}
                  className="docpdf"
                />
              ) : (
                <img
                  src={docPreviews[reviewingDoc].url}
                  alt={reviewingDoc}
                  style={{
                    transform: `scale(${docZoom}) rotate(${docRotate}deg)`,
                  }}
                />
              )}
            </div>

            <div className="docmodalfoot">
              {!docPreviews[reviewingDoc].fileType.includes('pdf') && (
                <div className="doccontrols">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setDocZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  >
                    <ZoomOut size={14} />
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setDocZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  >
                    <ZoomIn size={14} />
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setDocRotate((r) => (r + 90) % 360)}
                  >
                    <RotateCw size={14} />
                  </button>
                </div>
              )}
              <div className="doccontrols">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setDocPreviews((prev) => {
                      const copyPrev = { ...prev };
                      delete copyPrev[reviewingDoc];
                      return copyPrev;
                    });
                    setReviewingDoc(null);
                  }}
                >
                  <Trash2 size={14} /> Remove
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    if (!checkedDocs.includes(reviewingDoc)) toggleDoc(reviewingDoc);
                    setReviewingDoc(null);
                  }}
                >
                  <Check size={14} />{' '}
                  {checkedDocs.includes(reviewingDoc) ? 'Verified' : 'Mark Verified'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AiVoiceChat
        lang={lang}
        onChangeLang={(nextLang) => {
          setLang(nextLang);
          setToast(`Language set to ${langs[nextLang].label}`);
        }}
        activeFormId={active || undefined}
        activeField={field}
        formContext={{
          docs: form ? form.docs[lang] : forms[0].docs[lang],
          fieldHint: field ? fieldRules[field].hint[lang] : undefined,
          fieldRule: field ? fieldRules[field].rule[lang] : undefined,
        }}
        speakText={(txt, langOverride) => speak(txt, undefined, langOverride)}
        onAction={(action) => {
          if (action.type === 'open_form' && action.formId) {
            start(action.formId, lang);
          } else if (action.type === 'open_settings') {
            reset();
            setTab('settings');
            navigate('/settings');
          }
        }}
      />

      {toast && (
        <div className="toast">
          <Check size={16} />
          {toast}
          <button onClick={() => setToast('')}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
