import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { langs, type Lang } from '../data';
import { apiAiChat } from '../firebase';
import { newRequestSignal, registerRecognition, stopAllVoiceAndAudio } from '../voiceManager';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  detectedLabel?: string;
};

type AiVoiceChatProps = {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  activeFormId?: string;
  activeField?: string;
  formContext?: { docs?: string[]; fieldHint?: string; fieldRule?: string };
  speakText: (text: string, langOverride?: Lang) => void;
  onAction: (action: { type: 'open_form' | 'open_settings'; formId?: string }) => void;
};

const welcomes: Record<Lang, string> = {
  en: 'Hi! I am Orvya AI. Ask me about required documents, field rules, or say "open scholarship form".',
  hi: 'नमस्ते! मैं Orvya AI हूँ। मुझसे दस्तावेज़, नियम या फ़ॉर्म खोलने के बारे में पूछें।',
  pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ Orvya AI ਹਾਂ। ਦਸਤਾਵੇਜ਼ਾਂ, ਨਿਯਮਾਂ ਜਾਂ ਫਾਰਮ ਖੋਲ੍ਹਣ ਬਾਰੇ ਪੁੱਛੋ।',
  mr: 'नमस्कार! मी Orvya AI आहे. कागदपत्रे, नियम किंवा फॉर्मबद्दल मला विचारा.',
  bn: 'নমস্কার! আমি Orvya AI। নথি, নিয়ম বা ফর্ম খোলার বিষয়ে আমাকে জিজ্ঞাসা করুন।',
  ta: 'வணக்கம்! நான் Orvya AI. ஆவணங்கள், விதிகள் அல்லது படிவம் திறப்பது பற்றி கேளுங்கள்.',
};

const quickChips: Record<Lang, string[]> = {
  en: ['Required documents?', 'Help with this step', 'Hands-free voice mode', 'Open scholarship form'],
  hi: ['कौन से दस्तावेज़ चाहिए?', 'इस चरण में मदद करें', 'हैंड्स-फ़्री आवाज़ मोड', 'छात्रवृत्ति फ़ॉर्म खोलें'],
  pa: ['ਕਿਹੜੇ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ?', 'ਇਸ ਕਦਮ ਵਿੱਚ ਮਦਦ', 'ਹੈਂਡਸ-ਫ੍ਰੀ ਆਵਾਜ਼ ਮੋਡ', 'ਵਜ਼ੀਫ਼ਾ ਫਾਰਮ ਖੋਲ੍ਹੋ'],
  mr: ['कोणती कागदपत्रे लागतात?', 'या पायरीसाठी मदत', 'हँड्स-फ्री मोड'],
  bn: ['কোন নথি প্রয়োজন?', 'এই ধাপে সাহায্য', 'হ্যান্ডস-ফ্রি মোড'],
  ta: ['தேவையான ஆவணங்கள்?', 'இந்தப் படிக்கு உதவி', 'ஹேண்ட்ஸ்-ஃப்ரீ முறை'],
};

export function AiVoiceChat({
  lang,
  onChangeLang,
  activeFormId,
  activeField,
  formContext,
  speakText,
  onAction,
}: AiVoiceChatProps) {
  const [open, setOpen] = useState(false);
  const [autoVoice, setAutoVoice] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'welcome', role: 'assistant', text: welcomes[lang] },
  ]);

  const recRef = useRef<any>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      stopAllVoiceAndAudio();
    };
  }, []);

  const closeChat = () => {
    stopAllVoiceAndAudio();
    setListening(false);
    setSending(false);
    setOpen(false);
  };

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ id: 'welcome', role: 'assistant', text: welcomes[lang] }];
      }
      return prev;
    });
  }, [lang]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!textOverride) setInput('');

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    const res = await apiAiChat({
      message: text,
      lang,
      activeFormId,
      activeField,
      formContext,
    });
    setSending(false);

    const replyText = res.reply || res.error || 'Sorry, I could not process that.';
    const detectedLang =
      res.detectedLanguage && res.detectedLanguage in langs ? (res.detectedLanguage as Lang) : undefined;
    const showDetected = Boolean(
      res.detectionLabel && (res.isMixed || (detectedLang && detectedLang !== lang))
    );
    const botMsg: ChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      text: replyText,
      detectedLabel: showDetected ? res.detectionLabel : undefined,
    };
    setMessages((prev) => [...prev, botMsg]);

    if (autoVoice) {
      speakText(replyText, detectedLang);
    }
    if (res.action) {
      onAction(res.action);
    }
  };

  const stopMic = () => {
    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.onerror = null;
        recRef.current.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    setListening(false);
  };

  const toggleVoiceInput = (overrideLocale?: string) => {
    if (listening && !overrideLocale) {
      stopMic();
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Speech recognition is unavailable in this browser. Please type your question.',
        },
      ]);
      return;
    }

    const r = new SR();
    recRef.current = r;
    registerRecognition(r);
    r.lang = overrideLocale || langs[lang].speech;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onstart = () => setListening(true);
    r.onend = () => stopMic();
    r.onerror = (e: any) => {
      if (e?.error === 'language-not-supported' && !overrideLocale) {
        stopMic();
        toggleVoiceInput(langs[lang].fallbackSpeech);
        return;
      }
      stopMic();
    };
    r.onresult = (e: any) => {
      const spoken = e.results?.[0]?.[0]?.transcript?.trim();
      if (spoken) {
        sendMessage(spoken);
      }
    };
    try {
      r.start();
    } catch {
      stopMic();
    }
  };

  return (
    <>
      <button
        type="button"
        className={'aifab ' + (open ? 'open' : '')}
        onClick={() => (open ? closeChat() : setOpen(true))}
        aria-label="Open Orvya AI Voice Assistant"
      >
        {open ? <X size={20} /> : <Sparkles size={20} />}
        <span>{open ? 'Close AI' : 'AI Voice Chat'}</span>
      </button>

      {open && (
        <section className="aichat" aria-label="Orvya AI Voice Assistant">
          <div className="aichathead">
            <div className="aichattitle">
              <span className="aibadge">
                <Bot size={16} />
              </span>
              <div>
                <b>Orvya AI Voice Assistant</b>
                <small>{langs[lang].label} · Voice & Chat</small>
              </div>
            </div>
            <div className="aichatcontrols">
              <select
                aria-label="AI chat language"
                value={lang}
                onChange={(e) => onChangeLang(e.target.value as Lang)}
              >
                {Object.entries(langs).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="iconbtn"
                onClick={() => {
                  const next = !autoVoice;
                  if (!next) stopAllVoiceAndAudio();
                  setAutoVoice(next);
                }}
                title={autoVoice ? 'Mute auto-speak' : 'Enable auto-speak'}
                aria-label="Toggle voice replies"
              >
                {autoVoice ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
              <button
                type="button"
                className="iconbtn"
                onClick={closeChat}
                aria-label="Close AI chat"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="aichatbody">
            {messages.map((m) => (
              <div key={m.id} className={'aimsg ' + m.role}>
                <div className="aimsgcontent">
                  <p>{m.text}</p>
                  {m.detectedLabel && (
                    <small className="aidetecttag">AI detected: {m.detectedLabel}</small>
                  )}
                </div>
                {m.role === 'assistant' && (
                  <button
                    type="button"
                    className="aispeakbtn"
                    onClick={() => speakText(m.text)}
                    aria-label="Listen to reply"
                  >
                    <Volume2 size={12} />
                  </button>
                )}
              </div>
            ))}
            {sending && <div className="aimsg assistant">Thinking…</div>}
            <div ref={endRef} />
          </div>

          <div className="aichips">
            {quickChips[lang].map((chip) => (
              <button key={chip} type="button" onClick={() => sendMessage(chip)}>
                {chip}
              </button>
            ))}
          </div>

          <form
            className="aichatinput"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <button
              type="button"
              className={'aimic ' + (listening ? 'listening' : '')}
              onClick={() => toggleVoiceInput()}
              aria-label={listening ? 'Stop listening' : 'Speak to AI'}
            >
              {listening ? <Square size={14} /> : <Mic size={16} />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'Listening…' : `Ask in ${langs[lang].label}…`}
            />
            <button type="submit" className="aisend" disabled={!input.trim() || sending}>
              <Send size={15} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
