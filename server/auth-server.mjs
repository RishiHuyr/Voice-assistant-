import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.join(__dirname, '..');
const ENV_FILE = path.join(ROOT_DIR, '.env');
const DATA_DIR = path.join(__dirname, 'data');

function loadEnvFile() {
  try {
    if (!fs.existsSync(ENV_FILE)) return;
    const lines = fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch {
    // ignore .env read errors
  }
}

loadEnvFile();

const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');
const PORT = Number(process.env.AUTH_PORT || 4000);
const FIREBASE_DB_URL = 'https://orvya-voice-assistant-default-rtdb.firebaseio.com';
const COOKIE_NAME = 'orvya_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getXaiKey() {
  const k = String(process.env.XAI_API_KEY || '').trim();
  if (!k || k === 'your_actual_grok_api_key') return '';
  return k;
}

fs.mkdirSync(DATA_DIR, { recursive: true });

function getSessionSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (fs.existsSync(SECRET_FILE)) return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, 'utf8');
  return secret;
}

const SESSION_SECRET = getSessionSecret();

function readUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[COOKIE_NAME]);
  if (!session?.email) return null;
  const users = readUsers();
  const user = users[session.email];
  if (!user) return null;
  return { name: user.name, email: user.email, createdAt: user.createdAt };
}

function userKey(email) {
  return email.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function setSessionCookie(res, user) {
  const token = signToken({
    email: user.email,
    name: user.name,
    exp: Date.now() + SESSION_TTL_MS,
  });
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
  );
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

async function mirrorUserToFirebase(user) {
  try {
    await fetch(`${FIREBASE_DB_URL}/users/${encodeURIComponent(userKey(user.email))}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        lastLoginAt: new Date().toISOString(),
      }),
    });
  } catch {
    // non-blocking Firebase mirror
  }
}

const LANG_NAMES = {
  en: 'English',
  hi: 'Hindi',
  pa: 'Punjabi',
  mr: 'Marathi',
  bn: 'Bengali',
  ta: 'Tamil',
};

function normalizeIndicDigits(text) {
  const ranges = [
    [0x0966, 0x096f], // Devanagari
    [0x0a66, 0x0a6f], // Gurmukhi
    [0x09e6, 0x09ef], // Bengali
    [0x0be6, 0x0bef], // Tamil
  ];
  return String(text || '').replace(/[\u0966-\u096f\u0a66-\u0a6f\u09e6-\u09ef\u0be6-\u0bef]/g, (ch) => {
    const code = ch.charCodeAt(0);
    for (const [start, end] of ranges) {
      if (code >= start && code <= end) return String(code - start);
    }
    return ch;
  });
}

function detectSpokenLanguages(text, selectedLang = 'en') {
  const raw = String(text || '').trim();
  const fallback = LANG_NAMES[selectedLang] ? selectedLang : 'en';
  const found = [];
  const addLang = (code) => {
    if (LANG_NAMES[code] && !found.includes(code)) found.push(code);
  };

  if (/[\u0A00-\u0A7F]/.test(raw)) addLang('pa');
  if (/[\u0980-\u09FF]/.test(raw)) addLang('bn');
  if (/[\u0B80-\u0BFF]/.test(raw)) addLang('ta');

  if (/[\u0900-\u097F]/.test(raw)) {
    const isMarathi =
      /(?:माझे|माझा|माझ्या|आहे|आहेत|नाही|तुमचे|तुमचा|तुम्ही|पायरी|कागदपत्रे|शेतकरी|रहिवासी|शिष्यवृत्ती|होय|पुढे)/.test(
        raw
      );
    const isHindi = /(?:मेरा|मेरी|मेरे|हूँ|हूं|है|हैं|नहीं|आपका|आपके|कृपया|हाँ|हां|आगे|किसान|पढ़ाते)/.test(raw);
    if (isMarathi && !isHindi) addLang('mr');
    else if (fallback === 'mr' && !isHindi) addLang('mr');
    else addLang('hi');
  }

  const latinWords = raw.match(/[A-Za-z]+/g) || [];
  if (latinWords.length > 0) {
    const lower = raw.toLowerCase();
    const romanHindi =
      /\b(mera|meri|mere|naam|pita|pitaji|papa|mata|aay|lakh|lakhs|hazaar|hajar|karod|saalana|pata|gaon|shahar|rehta|rehti|hoon|hun|hain|hai|kya|kaise|kahan|haan|han|nahi|shukriya|kisan|mazdoor|vyapari|sarkari|naukri|madad|dastavez|chahiye|kholo|bharo|aage|piche)\b/.test(
        lower
      );
    const romanPunjabi = /\b(tuhada|tuhade|tuhadi|sat\s*sri\s*akal|pind|kidda|haanji|agge|pichhe|wazeefa|vazeefa)\b/.test(
      lower
    );
    const romanMarathi = /\b(majha|mazha|majhe|mazhe|ahe|ahet|kuthla|kagadpatre|pudhe)\b/.test(lower);
    const englishCue =
      /\b(my|name|is|am|this|myself|father|mother|teaches|teacher|works|farmer|doctor|engineer|business|driver|income|annual|year|every|rupees|from|live|living|address|born|date|birth|email|mobile|phone|number|category|general|education|studying|diploma|degree|certificate|purpose|confirm|yes|next|continue|please|help|documents|open|form|start|voice|settings|what|how|which|the|and|in|of|at|dot)\b/.test(
        lower
      );

    if (romanPunjabi) addLang('pa');
    if (romanMarathi) addLang('mr');
    if (romanHindi) addLang('hi');
    if (englishCue || (!romanHindi && !romanPunjabi && !romanMarathi)) {
      addLang('en');
    }
  }

  if (found.length === 0) addLang(fallback);

  const primaryLang = found[0];
  const isMixed = found.length > 1;
  const detectionLabel = found.map((c) => LANG_NAMES[c]).join(' + ');
  return {
    detectedLanguage: primaryLang,
    detectedLanguages: found,
    isMixed,
    detectionLabel,
  };
}

const WORD_NUMS = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  shunya: 0, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
  dedh: 1.5, dhai: 2.5,
  शून्य: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
  डेढ़: 1.5, ढाई: 2.5,
  ਸਿਫ਼ਰ: 0, ਇੱਕ: 1, ਦੋ: 2, ਤਿੰਨ: 3, ਚਾਰ: 4, ਪੰਜ: 5, ਛੇ: 6, ਸੱਤ: 7, ਅੱਠ: 8, ਨੌ: 9, ਦਸ: 10,
};

const MONTHS = {
  jan: '01', january: '01', janvari: '01', जनवरी: '01', ਜਨਵਰੀ: '01', जानेवारी: '01', জানুয়ারি: '01',
  feb: '02', february: '02', farvari: '02', फरवरी: '02', फ़रवरी: '02', ਫਰਵਰੀ: '02', फेब्रुवारी: '02', ফেব্রুয়ারি: '02',
  mar: '03', march: '03', मार्च: '03', ਮਾਰਚ: '03', মার্চ: '03',
  apr: '04', april: '04', aprail: '04', अप्रैल: '04', ਅਪ੍ਰੈਲ: '04', एप्रिल: '04', এপ্রিল: '04',
  may: '05', mai: '05', मई: '05', ਮਈ: '05', मे: '05', মে: '05',
  jun: '06', june: '06', joon: '06', जून: '06', ਜੂন: '06', জুন: '06',
  jul: '07', july: '07', julai: '07', जुलाई: '07', ਜੁਲਾਈ: '07', जुलै: '07', জুলাই: '07',
  aug: '08', august: '08', agast: '08', अगस्त: '08', ਅਗਸਤ: '08', ऑगस्ट: '08', আগস্ট: '08',
  sep: '09', sept: '09', september: '09', sitambar: '09', सितंबर: '09', ਸਤੰਬਰ: '09', सप्टेंबर: '09', সেপ্টেম্বর: '09',
  oct: '10', october: '10', aktubar: '10', अक्टूबर: '10', ਅਕਤੂਬਰ: '10', ऑक्टोबर: '10', অক্টোবর: '10',
  nov: '11', november: '11', navambar: '11', नवंबर: '11', ਨਵੰਬਰ: '11', नोव्हेंबर: '11', নভেম্বর: '11',
  dec: '12', december: '12', disambar: '12', दिसंबर: '12', ਦਸੰਬਰ: '12', डिसेंबर: '12', ডিসেম্বর: '12',
};

function validateExtracted(field, val) {
  const v = String(val || '').trim();
  if (!v) return { ok: false, reason: 'No clear value found.' };
  if (field === 'email' && !/^\S+@\S+\.\S+$/.test(v)) {
    return { ok: false, reason: 'Please provide a valid email address.' };
  }
  if (field === 'phone' && v.replace(/\D/g, '').length < 10) {
    return { ok: false, reason: 'Please provide a 10-digit mobile number.' };
  }
  if (field === 'income' && !/\d/.test(v)) {
    return { ok: false, reason: 'Please mention an income amount in numbers.' };
  }
  if (field === 'name' && v.length < 2) {
    return { ok: false, reason: 'Please say your full name clearly.' };
  }
  return { ok: true };
}

function smartExtractField({ transcript, field, lang }) {
  const raw = normalizeIndicDigits(String(transcript || '').trim());
  const lower = raw.toLowerCase();
  const l = ['en', 'hi', 'pa', 'mr', 'bn', 'ta'].includes(lang) ? lang : 'en';
  const langMeta = detectSpokenLanguages(raw, l);
  const replyLang = langMeta.detectedLanguage || l;

  const followUps = {
    en: `I couldn't clearly catch your ${field}. Could you please repeat just that detail?`,
    hi: `यह स्पष्ट नहीं था। कृपया ${field} फिर से स्पष्ट बोलें।`,
    pa: `ਇਹ ਸਾਫ਼ ਨਹੀਂ ਸੀ। ਕਿਰਪਾ ਕਰਕੇ ${field} ਦੁਬਾਰਾ ਬੋਲੋ।`,
    mr: `हे स्पष्ट नव्हते. कृपया ${field} पुन्हा स्पष्ट बोला.`,
    bn: `এটি স্পষ্ট ছিল না। অনুগ্রহ করে ${field} আবার স্পষ্ট করে বলুন।`,
    ta: `இது தெளிவாக இல்லை. தயவுசெய்து ${field} மீண்டும் தெளிவாகச் சொல்லவும்.`,
  };

  const askAgain = (reason) => ({
    status: 'ambiguous',
    extractedValue: '',
    confidence: 0.2,
    followUpQuestion: followUps[replyLang] || reason || followUps.en,
    reason,
    source: 'ai-lang-detector',
    ...langMeta,
  });

  if (!raw || raw.length < 2 || /\b(don't know|not sure|hello|hi there|um+|uh+)\b/i.test(lower)) {
    return askAgain('Answer was unclear or incomplete.');
  }

  let extracted = '';

  if (field === 'name') {
    const m =
      raw.match(/(?:my name is|i am|this is|name is|myself)\s+([^\d.,!?]{2,50}?)(?:\s+(?:and|i am|from|studying|born|my|living|aur|main|hai)\b|[.,]|$)/i) ||
      raw.match(/(?:mera\s+naam|my\s+naam|naam)\s+([^\d.,!?]{2,50}?)(?:\s+(?:hai|hain|h|aur)\b|[.,]|$)/i) ||
      raw.match(/(?:मेरा नाम|माझे नाव|ਮੇਰਾ ਨਾਮ|আমার নাম|என் பெயர்)\s+(.+?)(?:\s+(?:है|आहे|ਹੈ|हूँ|हूं)|[.,।]|$)/);
    extracted = (m ? m[1] : raw).replace(/[.,।]+$/, '').trim();
    if (extracted.split(/\s+/).length > 5 && !m) {
      return askAgain('Please say only your full name.');
    }
  } else if (field === 'fatherOccupation') {
    const occMap = [
      [/(?:teach|teaches|teacher|professor|lecturer|school.*teach|टीचर|अध्यापक|शिक्षक|पढ़ाते|मास्टर|ਅਧਿਆਪਕ|শিক্ষক|ஆசிரியர்)/i, 'Teacher'],
      [/(?:farm|farmer|farming|agriculture|kisan|खेती|किसान|शेतकरी|ਕਿਸਾਨ|ਖੇਤੀ|কৃষক|விவசாயி)/i, 'Farmer'],
      [/(?:doctor|physician|clinic|hospital.*treat|डॉक्टर|चिकित्सक|ਡਾਕਟਰ|চিকিৎসক|மருத்துவர்)/i, 'Doctor'],
      [/(?:engineer|software|developer|इंजीनियर|अभियंता|ਇੰਜੀਨੀਅਰ|প্রকৌশলী|பொறியாளர்)/i, 'Engineer'],
      [/(?:business|shop|shopkeeper|merchant|trader|vyapari|dukaan|बिजनेस|व्यापार|व्यापारी|दुकान|दुकानदार|ਵਪਾਰ|ব্যবসায়ী|வியாபாரி)/i, 'Business'],
      [/(?:driver|drives|taxi|truck|ड्राइवर|चलाते|ਡਰਾਈਵਰ|চালক|ஓட்டுநர்)/i, 'Driver'],
      [/(?:govt|government\s+employee|clerk|officer|sarkari|सरकारी|ਨੌਕਰੀ|সরকারি|அரசு)/i, 'Government Employee'],
      [/(?:nurse|medical\s+staff|नर्स|ਨਰਸ|নার্স|செவிலியர்)/i, 'Nurse'],
      [/(?:police|constable|army|soldier|पुलिस|सेना|फौजी|ਪੁਲਿਸ|পুলিশ|காவல்)/i, 'Defence / Police'],
      [/(?:lawyer|advocate|वकील|ਵਕੀਲ|আইনজীবী|வழக்கறிஞர்)/i, 'Lawyer'],
      [/(?:mechanic|technician|electrician|carpenter|tailor|mazdoor|मजदूर|दर्जी|मिस्त्री|ਮਜ਼ਦੂਰ|শ্রমিক)/i, 'Skilled Technician'],
    ];
    for (const [rx, label] of occMap) {
      if (rx.test(raw)) {
        extracted = label;
        break;
      }
    }
    if (!extracted) {
      const m =
        raw.match(/(?:works as|is a|is an|occupation is|father is|kaam karte hain|karte hain)\s+(?:a|an)?\s*([A-Za-z\s-]{2,30})/i) ||
        raw.match(/(?:मेरे पिता|मेरे पापा|माझे वडील|ਮੇਰੇ ਪਿਤਾ)\s+(.+?)(?:\s+(?:हैं|है|आहेत|ਹਨ|करते हैं)|[.,।]|$)/);
      if (m) extracted = m[1].trim().replace(/[.,।]+$/, '');
    }
  } else if (field === 'income') {
    const lakhMatch = lower.match(/(\d+(?:\.\d+)?|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|chaar|paanch|panch|chhe|saat|aath|nau|das|dedh|dhai)\b|एक|दो|तीन|चार|पांच|पाँच|छह|सात|आठ|नौ|दस|डेढ़|ढाई|ਇੱਕ|ਦੋ|ਤਿੰਨ|ਚਾਰ|ਪੰਜ|ਛੇ|ਸੱਤ|ਅੱਠ|ਨੌ|ਦਸ)\s*(?:lakh|lakhs|lac|lacs|l\b|लाख|ਲੱਖ|লাখ|লক্ষ|லட்சம்)/i);
    const thousandMatch = lower.match(/(\d+(?:\.\d+)?|\b(?:ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|das)\b|दस|बीस|तीस|चालीस|पचास)\s*(?:thousand|k\b|hazaar|hajar|हज़ार|हजार|ਹਜ਼ਾਰ|হাজার|ஆயிரம்)/i);
    const croreMatch = lower.match(/(\d+(?:\.\d+)?|\b(?:one|two|three|ek|do|teen)\b|एक|दो|तीन|ਇੱਕ|ਦੋ|ਤਿੰਨ)\s*(?:crore|karod|करोड़|ਕਰੋੜ|कोटी|কোটি|கோடி)/i);
    if (croreMatch) {
      const n = Number(WORD_NUMS[croreMatch[1]] ?? croreMatch[1]);
      if (!Number.isNaN(n)) extracted = String(Math.round(n * 10000000));
    } else if (lakhMatch) {
      const n = Number(WORD_NUMS[lakhMatch[1]] ?? lakhMatch[1]);
      if (!Number.isNaN(n)) extracted = String(Math.round(n * 100000));
    } else if (thousandMatch) {
      const n = Number(WORD_NUMS[thousandMatch[1]] ?? thousandMatch[1]);
      if (!Number.isNaN(n)) extracted = String(Math.round(n * 1000));
    } else {
      const numMatch = raw.replace(/,/g, '').match(/\d{4,9}/);
      if (numMatch) extracted = numMatch[0];
    }
  } else if (field === 'phone') {
    const converted = raw
      .split(/\s+/)
      .map((tok) => {
        const k = tok.toLowerCase();
        return WORD_NUMS[k] !== undefined ? String(WORD_NUMS[k]) : WORD_NUMS[tok] !== undefined ? String(WORD_NUMS[tok]) : tok;
      })
      .join('');
    const digits = converted.replace(/\D/g, '');
    if (digits.length >= 10) extracted = digits.slice(-10);
  } else if (field === 'email') {
    const normalized = raw
      .toLowerCase()
      .replace(/\s+(?:at|एट|अट|ऐट)\s+/g, '@')
      .replace(/\s+(?:dot|डॉट|डाट)\s+/g, '.')
      .replace(/.*?\b(?:email is|mail is|id is|email hai|mail hai)\s+/i, '')
      .replace(/(?:मेरा ईमेल|ईमेल)\s+/g, '')
      .replace(/\s+/g, '')
      .replace(/[.,;।]+$/, '');
    const m = normalized.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/);
    if (m) extracted = m[0];
  } else if (field === 'dob') {
    const cleanedDob = lower.replace(/(\d+)(st|nd|rd|th)/g, '$1');
    const m = cleanedDob.match(/(\d{1,2})\s+([^\s\d/,-]+)\s+(\d{4})/);
    if (m && MONTHS[m[2]]) {
      extracted = `${m[1].padStart(2, '0')}/${MONTHS[m[2]]}/${m[3]}`;
    } else {
      const slash = raw.match(/\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/);
      if (slash) extracted = slash[0];
    }
  } else if (field === 'address') {
    extracted = raw
      .replace(/^(?:my address is|i live in|i live at|address is|from|mera address|mera pata|main)\s+/i, '')
      .replace(/^(?:मेरा पता|मैं|माझा पत्ता|ਮੇਰਾ ਪਤਾ|আমার ঠিকানা|என் முகவரி)\s+/u, '')
      .replace(/\s+(?:में रहता हूँ|में रहती हूँ|mein rehta hoon|mein rehti hoon|rehta hoon|hai|आहे|ਹੈ)$/iu, '')
      .replace(/[.,।]+$/, '')
      .trim();
  } else if (field === 'category') {
    const catMap = [
      [/\b(General|जनरल|सामान्य|जर्नल|ਜਨਰਲ)\b/i, 'General'],
      [/\b(OBC|ओबीसी|ओ\.बी\.सी|ਓਬੀਸੀ)\b/i, 'OBC'],
      [/\b(SC|एससी|एस\.सी|ਐਸਸੀ)\b/i, 'SC'],
      [/\b(ST|एसटी|एस\.टी|ਐਸਟੀ)\b/i, 'ST'],
      [/\b(EWS|ईडब्ल्यूएस|ई\.डब्ल्यू\.एस)\b/i, 'EWS'],
    ];
    for (const [rx, label] of catMap) {
      if (rx.test(raw)) {
        extracted = label;
        break;
      }
    }
    if (!extracted) extracted = raw.replace(/[.।]+$/, '').trim();
  } else if (field === 'education') {
    const eduMap = [
      [/(?:b\.?\s*tech|bachelor of technology|computer science engineering|बी\.?\s*टेक|बीटेक|btech)/i, 'B.Tech / B.E.'],
      [/(?:12th|twelfth|higher secondary|hsc|12वीं|बारहवीं|१२वी)/i, '12th Pass'],
      [/(?:10th|tenth|ssc|matric|10वीं|दसवीं|१०वी)/i, '10th Pass'],
      [/(?:diploma|polytechnic|डिप्लोमा|पॉलिटेक्निक)/i, 'Diploma'],
      [/(?:b\.?\s*a\.?|b\.?\s*sc\.?|b\.?\s*com\.?|graduation|graduate|ग्रेजुएट|स्नातक|बीए|बीएससी|बीकॉम)/i, 'B.A. / B.Sc.'],
      [/(?:m\.?\s*tech|mba|mca|m\.?\s*sc|postgraduate|masters|पोस्ट ग्रेजुएट|एमटेक|एमबीए|एमसीए)/i, 'Postgraduate'],
    ];
    for (const [rx, label] of eduMap) {
      if (rx.test(raw)) {
        extracted = label;
        break;
      }
    }
    if (!extracted) extracted = raw.replace(/[.।]+$/, '').trim();
  } else if (field === 'purpose') {
    const purposeMap = [
      [/(?:scholar|छात्रवृत्ति|स्कॉलरशिप|वजीफा|ਵਜ਼ੀਫ਼ਾ|शिष्यवृत्ती|বৃত্তি|உதவித்தொகை)/i, 'Scholarship Verification'],
      [/(?:bonafide|बोनाफाइड|बोनाफ़ाइड)/i, 'Bonafide Certificate'],
      [/(?:bank|बैंक|ਬੈਂਕ|बँक|ব্যাংক|வங்கி)/i, 'Bank Account'],
      [/(?:hostel|हॉस्टल|छात्रावास)/i, 'Hostel Admission'],
    ];
    for (const [rx, label] of purposeMap) {
      if (rx.test(raw)) {
        extracted = label;
        break;
      }
    }
    if (!extracted) {
      extracted = raw
        .replace(/^(?:it is for|for|purpose is|ये|यह)\s+/i, '')
        .replace(/[.।]+$/, '')
        .trim();
    }
  } else {
    extracted = raw
      .replace(/^(?:it is|my .*? is|the .*? is|मेरा .*? है)\s+/i, '')
      .replace(/[.।]+$/, '')
      .trim();
  }

  const check = validateExtracted(field, extracted);
  if (!check.ok) {
    return askAgain(check.reason);
  }

  return {
    status: 'extracted',
    extractedValue: extracted,
    confidence: 0.9,
    followUpQuestion: '',
    reason: 'Extracted successfully',
    source: 'ai-lang-detector',
    ...langMeta,
  };
}

async function extractWithGrok({ transcript, field, fieldLabel, fieldHint, fieldRule, lang, formTitle }) {
  const localLangMeta = detectSpokenLanguages(transcript, lang);
  const apiKey = getXaiKey();
  if (!apiKey) {
    return smartExtractField({ transcript, field, lang });
  }

  try {
    const systemPrompt = `You are ORVYA's multilingual AI form field extractor and language detector.
Users frequently speak in a different language than the selected UI language ("${lang}") or mix multiple languages (e.g. English inside Hindi, Hinglish like "Mera naam Mohammad Faisal hai", Punjabi/Marathi/Bengali/Tamil mixed with English).
Rules:
1. Auto-detect the language(s) actually spoken in the transcript using ISO codes from ["en","hi","pa","mr","bn","ta"] (including Hinglish/Romanized Hindi as "hi" + "en" when mixed).
2. Extract ONLY the exact concise value for the requested form field, regardless of what language(s) were mixed.
   Examples:
   - UI lang "hi", transcript "My name is Mohammad Faisal" -> extractedValue: "Mohammad Faisal", detectedLanguage: "en", detectedLanguages: ["en"], isMixed: false
   - UI lang "hi", transcript "मेरा नाम Mohammad Faisal है" -> extractedValue: "Mohammad Faisal", detectedLanguage: "hi", detectedLanguages: ["hi","en"], isMixed: true
   - UI lang "en", transcript "Mere papa government school mein teacher hain" -> extractedValue: "Teacher", detectedLanguage: "hi", detectedLanguages: ["hi","en"], isMixed: true
   - UI lang "hi", transcript "My father earns 3 lakh per year" -> extractedValue: "300000", detectedLanguage: "en", detectedLanguages: ["en"], isMixed: false
3. Never invent personal data.
4. If the transcript is ambiguous, off-topic, or invalid for the field, set status to "ambiguous" or "invalid" and write a concise followUpQuestion in the detected primary language.
5. Respond ONLY with valid JSON:
{"status":"extracted"|"ambiguous"|"invalid","extractedValue":"string","confidence":0.0-1.0,"followUpQuestion":"string","reason":"string","detectedLanguage":"en|hi|pa|mr|bn|ta","detectedLanguages":["en"],"isMixed":false}`;

    const res = await fetch('https://api.x.ai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: process.env.XAI_CHAT_MODEL || 'grok-3-mini',
        temperature: 0.1,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: JSON.stringify({
              formTitle,
              field,
              fieldLabel,
              fieldHint,
              fieldRule,
              selectedUiLang: lang,
              transcript,
            }),
          },
        ],
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content || '';
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const langsList =
          Array.isArray(parsed.detectedLanguages) && parsed.detectedLanguages.length
            ? parsed.detectedLanguages.filter((c) => LANG_NAMES[c])
            : localLangMeta.detectedLanguages;
        const primary = LANG_NAMES[parsed.detectedLanguage]
          ? parsed.detectedLanguage
          : langsList[0] || localLangMeta.detectedLanguage;
        const isMixed = typeof parsed.isMixed === 'boolean' ? parsed.isMixed : langsList.length > 1;
        const detectionLabel = (langsList.length ? langsList : [primary]).map((c) => LANG_NAMES[c]).join(' + ');

        if (parsed.status === 'extracted') {
          const check = validateExtracted(field, parsed.extractedValue);
          if (!check.ok) {
            return {
              status: 'invalid',
              extractedValue: '',
              confidence: 0.3,
              followUpQuestion: check.reason,
              reason: check.reason,
              source: 'grok-ai',
              detectedLanguage: primary,
              detectedLanguages: langsList,
              isMixed,
              detectionLabel,
            };
          }
        }
        return {
          ...parsed,
          source: 'grok-ai',
          detectedLanguage: primary,
          detectedLanguages: langsList,
          isMixed,
          detectionLabel,
        };
      }
    }
  } catch {
    // fallback to smart extractor below
  }

  return smartExtractField({ transcript, field, lang });
}

async function buildAiReply({ message, lang, activeFormId, activeField, formContext }) {
  const q = String(message || '').toLowerCase();
  const selectedLang = ['en', 'hi', 'pa', 'mr', 'bn', 'ta'].includes(lang) ? lang : 'en';
  const langMeta = detectSpokenLanguages(message, selectedLang);
  const l = langMeta.detectedLanguage || selectedLang;

  const xaiKey = getXaiKey();
  if (xaiKey) {
    try {
      const sys = `You are Orvya AI Voice Assistant helping users complete public forms. Auto-detect the user's language (even if they mix Hindi + English / Hinglish or switch from UI language "${selectedLang}" to another language) and reply naturally in the user's detected language(s). Keep replies concise (2-3 sentences), clear, and ready to be spoken aloud. Never invent user data. Context: ${JSON.stringify(formContext || {})}`;
      const gRes = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${xaiKey}`,
        },
        body: JSON.stringify({
          model: process.env.XAI_CHAT_MODEL || 'grok-3-mini',
          temperature: 0.4,
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: String(message || '') },
          ],
        }),
      });
      if (gRes.ok) {
        const gData = await gRes.json();
        const txt = gData?.choices?.[0]?.message?.content;
        if (txt) return { reply: txt.trim(), source: 'grok-ai', ...langMeta };
      }
    } catch {
      // fall back to built-in multilingual assistant
    }
  }

  const formMatch =
    q.includes('scholar') || q.includes('छात्र') || q.includes('ਵਜ਼ੀ') || q.includes('wazeefa')
      ? 'scholar'
      : q.includes('student') || q.includes('पंजी') || q.includes('ਵਿਦਿਆਰਥੀ')
        ? 'student'
        : q.includes('cert') || q.includes('प्रमाण') || q.includes('ਸਰਟੀ')
          ? 'cert'
          : q.includes('bank') || q.includes('बैंक') || q.includes('ਬੈਂਕ')
            ? 'bank'
            : q.includes('ration') || q.includes('welfare') || q.includes('राशन')
              ? 'welfare'
              : q.includes('pension') || q.includes('पेंशन') || q.includes('ਪੈਨਸ਼ਨ')
                ? 'pension'
                : activeFormId || '';

  const docsInfo = formContext?.docs;
  const fieldHint = formContext?.fieldHint;
  const fieldRule = formContext?.fieldRule;

  if ((q.includes('doc') || q.includes('dastavez') || q.includes('दस्तावेज़') || q.includes('ਦਸਤਾਵੇਜ਼') || q.includes('कागद') || q.includes('নথি') || q.includes('ஆவண')) && docsInfo?.length) {
    const prefix = {
      en: `For this form, you need: ${docsInfo.join(', ')}.`,
      hi: `इस फ़ॉर्म के लिए ये दस्तावेज़ चाहिए: ${docsInfo.join(', ')}।`,
      pa: `ਇਸ ਫਾਰਮ ਲਈ ਇਹ ਦਸਤਾਵੇਜ਼ ਚਾਹੀਦੇ ਹਨ: ${docsInfo.join(', ')}।`,
      mr: `या फॉर्मसाठी ही कागदपत्रे लागतात: ${docsInfo.join(', ')}.`,
      bn: `এই ফর্মের জন্য এই নথিগুলি প্রয়োজন: ${docsInfo.join(', ')}।`,
      ta: `இந்தப் படிவத்திற்கு தேவையான ஆவணங்கள்: ${docsInfo.join(', ')}.`,
    };
    return { reply: prefix[l], ...langMeta };
  }

  if ((q.includes('help') || q.includes('rule') || q.includes('how') || q.includes('madad') || q.includes('kaise') || q.includes('मदद') || q.includes('ਮਦਦ') || q.includes('कैसे')) && activeField && fieldHint) {
    const prefix = {
      en: `${fieldHint} Rule: ${fieldRule || 'Required field'}.`,
      hi: `${fieldHint} नियम: ${fieldRule || 'अनिवार्य'}।`,
      pa: `${fieldHint} ਨਿਯਮ: ${fieldRule || 'ਲਾਜ਼ਮੀ'}।`,
      mr: `${fieldHint} नियम: ${fieldRule || 'आवश्यक'}.`,
      bn: `${fieldHint} নিয়ম: ${fieldRule || 'প্রয়োজনীয়'}।`,
      ta: `${fieldHint} விதி: ${fieldRule || 'தேவையானது'}.`,
    };
    return { reply: prefix[l], ...langMeta };
  }

  if (q.includes('hands') || q.includes('voice') || q.includes('mic') || q.includes('aawaz') || q.includes('आवाज़') || q.includes('ਆਵਾਜ਼')) {
    const replies = {
      en: 'You can tap the mic to speak, or enable Hands-Free Auto-Pilot in Settings so Orvya reads questions and listens automatically.',
      hi: 'आप बोलने के लिए माइक टैप कर सकते हैं, या सेटिंग्स में हैंड्स-फ़्री ऑटो-पायलट चालू कर सकते हैं।',
      pa: 'ਤੁਸੀਂ ਬੋਲਣ ਲਈ ਮਾਈਕ ਟੈਪ ਕਰ ਸਕਦੇ ਹੋ, ਜਾਂ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਹੈਂਡਸ-ਫ੍ਰੀ ਆਟੋ-ਪਾਇਲਟ ਚਾਲੂ ਕਰ ਸਕਦੇ ਹੋ।',
      mr: 'बोलण्यासाठी माइक टॅप करा किंवा सेटिंग्जमध्ये हँड्स-फ्री मोड सुरू करा.',
      bn: 'কথা বলতে মাইকে ট্যাপ করুন অথবা সেটিংসে হ্যান্ডস-ফ্রি মোড চালু করুন।',
      ta: 'பேச மைக்கைத் தட்டவும் அல்லது அமைப்புகளில் ஹேண்ட்ஸ்-ஃப்ரீ பயன்முறையை இயக்கவும்.',
    };
    return { reply: replies[l], action: { type: 'open_settings' }, ...langMeta };
  }

  if (q.includes('privacy') || q.includes('safe') || q.includes('निजी') || q.includes('ਸੁਰੱਖਿਅਤ')) {
    const replies = {
      en: 'Your form details and document previews stay private in your browser and your authenticated workspace.',
      hi: 'आपके फ़ॉर्म विवरण और दस्तावेज़ प्रीव्यू आपके ब्राउज़र और सुरक्षित खाते में ही रहते हैं।',
      pa: 'ਤੁਹਾਡੇ ਫਾਰਮ ਦੇ ਵੇਰਵੇ ਅਤੇ ਦਸਤਾਵੇਜ਼ ਤੁਹਾਡੇ ਬ੍ਰਾਊਜ਼ਰ ਅਤੇ ਸੁਰੱਖਿਅਤ ਖਾਤੇ ਵਿੱਚ ਹੀ ਰਹਿੰਦੇ ਹਨ।',
      mr: 'तुमची सर्व माहिती आणि कागदपत्रे तुमच्या ब्राउझर आणि सुरक्षित खात्यातच राहतात.',
      bn: 'আপনার ফর্মের তথ্য এবং নথি আপনার ব্রাউজার ও সুরক্ষিত অ্যাকাউন্টেই থাকে।',
      ta: 'உங்கள் படிவ விவரங்களும் ஆவணங்களும் உங்கள் உலாவி மற்றும் பாதுகாப்பான கணக்கிலேயே இருக்கும்.',
    };
    return { reply: replies[l], ...langMeta };
  }

  if (formMatch && (q.includes('open') || q.includes('start') || q.includes('fill') || q.includes('khol') || q.includes('bhar') || q.includes('खोल') || q.includes('शुरू') || q.includes('ਖੋਲ੍ਹ'))) {
    const replies = {
      en: `Opening the ${formMatch} form for you now.`,
      hi: `आपके लिए फ़ॉर्म खोल रहा हूँ।`,
      pa: `ਤੁਹਾਡੇ ਲਈ ਫਾਰਮ ਖੋਲ੍ਹ ਰਿਹਾ ਹਾਂ।`,
      mr: `तुमच्यासाठी फॉर्म उघडत आहे.`,
      bn: `আপনার জন্য ফর্মটি খোলা হচ্ছে।`,
      ta: `உங்களுக்காகப் படிவத்தைத் திறக்கிறேன்.`,
    };
    return { reply: replies[l], action: { type: 'open_form', formId: formMatch }, ...langMeta };
  }

  const defaults = {
    en: 'I am Orvya AI. Ask me about required documents, field rules, voice mode, or say "open scholarship form".',
    hi: 'मैं Orvya AI हूँ। मुझसे आवश्यक दस्तावेज़, फ़ॉर्म नियम, या "छात्रवृत्ति फ़ॉर्म खोलें" पूछें।',
    pa: 'ਮੈਂ Orvya AI ਹਾਂ। ਲੋੜੀਂਦੇ ਦਸਤਾਵੇਜ਼, ਨਿਯਮ ਜਾਂ ਫਾਰਮ ਸ਼ੁਰੂ ਕਰਨ ਬਾਰੇ ਪੁੱਛੋ।',
    mr: 'मी Orvya AI आहे. आवश्यक कागदपत्रे, नियम किंवा फॉर्मबद्दल मला विचारा.',
    bn: 'আমি Orvya AI। প্রয়োজনীয় নথি, নিয়ম বা ফর্ম শুরু করার বিষয়ে আমাকে জিজ্ঞাসা করুন।',
    ta: 'நான் Orvya AI. தேவையான ஆவணங்கள், விதிகள் அல்லது படிவம் தொடங்குவது பற்றி கேளுங்கள்.',
  };
  return { reply: defaults[l], ...langMeta };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'POST' && pathname === '/api/auth/signup') {
      const body = await readBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const confirmPassword = String(body.confirmPassword || '');

      if (name.length < 2) {
        return sendJson(res, 400, { error: 'Full name must be at least 2 characters.' });
      }
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      if (password !== confirmPassword) {
        return sendJson(res, 400, { error: 'Passwords do not match.' });
      }

      const users = readUsers();
      if (users[email]) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }

      const newUser = {
        name,
        email,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      users[email] = newUser;
      writeUsers(users);
      mirrorUserToFirebase(newUser);
      setSessionCookie(res, newUser);
      return sendJson(res, 201, {
        user: { name: newUser.name, email: newUser.email, createdAt: newUser.createdAt },
      });
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!/^\S+@\S+\.\S+$/.test(email) || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }

      const users = readUsers();
      const user = users[email];
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      mirrorUserToFirebase(user);
      setSessionCookie(res, user);
      return sendJson(res, 200, {
        user: { name: user.name, email: user.email, createdAt: user.createdAt },
      });
    }

    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, { user });
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      clearSessionCookie(res);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && pathname === '/api/ai/chat') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }
      const body = await readBody(req);
      const result = await buildAiReply(body);
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && pathname === '/api/ai/extract') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }
      const body = await readBody(req);
      const result = await extractWithGrok(body);
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && pathname === '/api/ai/transcribe') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }
      const xaiKey = getXaiKey();
      if (!xaiKey) {
        return sendJson(res, 200, { fallback: 'browser', transcript: '' });
      }
      const body = await readBody(req);
      const audioBase64 = String(body.audioBase64 || '');
      const mimeType = String(body.mimeType || 'audio/webm');
      const lang = String(body.lang || 'en');
      if (!audioBase64) {
        return sendJson(res, 400, { error: 'Missing audio payload.' });
      }
      const audioBuf = Buffer.from(audioBase64, 'base64');
      const fd = new FormData();
      fd.append('file', new Blob([audioBuf], { type: mimeType }), 'speech.webm');
      fd.append('model', process.env.XAI_STT_MODEL || 'whisper-large-v3');
      fd.append('language', lang.split('-')[0]);
      const sttRes = await fetch('https://api.x.ai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${xaiKey}` },
        body: fd,
      });
      if (!sttRes.ok) {
        return sendJson(res, 200, { fallback: 'browser', transcript: '' });
      }
      const sttData = await sttRes.json();
      return sendJson(res, 200, { transcript: sttData.text || '', source: 'grok-stt' });
    }

    if (req.method === 'POST' && pathname === '/api/ai/tts') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }
      const xaiKey = getXaiKey();
      if (!xaiKey) {
        return sendJson(res, 200, { fallback: 'browser' });
      }
      const body = await readBody(req);
      const text = String(body.text || '').trim();
      if (!text) return sendJson(res, 400, { error: 'Missing text' });
      const ttsRes = await fetch('https://api.x.ai/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${xaiKey}`,
        },
        body: JSON.stringify({
          model: process.env.XAI_TTS_MODEL || 'tts-1',
          input: text,
          voice: 'alloy',
        }),
      });
      if (!ttsRes.ok) {
        return sendJson(res, 200, { fallback: 'browser' });
      }
      const buf = Buffer.from(await ttsRes.arrayBuffer());
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      return res.end(buf);
    }

    // Protected submission routes: enforce authentication on the backend
    if (pathname.startsWith('/api/submissions')) {
      const user = getAuthenticatedUser(req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }
      const uKey = userKey(user.email);

      if (req.method === 'GET' && pathname === '/api/submissions') {
        const fbRes = await fetch(`${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}.json`);
        if (!fbRes.ok) {
          return sendJson(res, 502, { error: `Firebase HTTP ${fbRes.status}` });
        }
        const data = await fbRes.json();
        const items = data
          ? Object.values(data)
              .filter((item) => item && item.refId && item.id)
              .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
          : [];
        return sendJson(res, 200, { items });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/submissions/')) {
        const refId = decodeURIComponent(pathname.replace('/api/submissions/', ''));
        const body = await readBody(req);
        const fbRes = await fetch(
          `${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}/${encodeURIComponent(refId)}.json`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...body, ownerEmail: user.email }),
          }
        );
        if (!fbRes.ok) {
          return sendJson(res, 502, { error: `Firebase HTTP ${fbRes.status}` });
        }
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/submissions/')) {
        const refId = decodeURIComponent(pathname.replace('/api/submissions/', ''));
        const fbRes = await fetch(
          `${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}/${encodeURIComponent(refId)}.json`,
          { method: 'DELETE' }
        );
        return sendJson(res, fbRes.ok ? 200 : 502, { ok: fbRes.ok });
      }

      if (req.method === 'DELETE' && pathname === '/api/submissions') {
        const fbRes = await fetch(
          `${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}.json`,
          { method: 'DELETE' }
        );
        return sendJson(res, fbRes.ok ? 200 : 502, { ok: fbRes.ok });
      }
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Orvya auth server running on http://127.0.0.1:${PORT}`);
});
