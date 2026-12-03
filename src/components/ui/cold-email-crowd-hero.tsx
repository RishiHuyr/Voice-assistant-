"use client";

/* Orvya Landing Page: compact animated crowd hero + interactive features overview. */
import { useEffect, useRef } from "react";
import { animate, stagger } from "motion";
import {
  AudioLines,
  ChevronRight,
  FileCheck2,
  FileText,
  Languages,
  Mic,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";

const ASSET = (id: string) =>
  `https://wbarljqnwyapytycfglm.supabase.co/storage/v1/object/public/canvas_assets/c5b084d7-d978-4942-8775-19c92226e9c1/${id}.svg`;

const PEEPS = [
  "381d6479-f5b5-49ca-82f3-474c87c62996",
  "9df39fca-20db-4273-bf7e-488d04a13321",
  "3c8ee64a-67b3-4a2c-84d5-c665c725e7c5",
  "3ccafa92-f479-4885-a6fb-0af92993b7f6",
  "735686b6-9bd5-4ab1-9fe6-59c50b5e2eb0",
  "3f775475-8920-4f55-b7c1-16bf192a0b1f",
  "b56ceaf5-7fb3-40a2-bb1a-d41c547c71ca",
  "4bd0452d-b321-4488-b57a-0c52dc73ceb1",
  "5d3553c5-a46f-4238-bcb5-02ff60b0f907",
  "6669baf9-e6d8-476b-abd4-e3d52517aee8",
  "2a2fffcb-9e4e-4610-a2ec-c2c334e29001",
  "742a5c0b-c77f-4ab3-96eb-dbca387f5ff8",
  "da0b3073-d6fd-46d2-a1f6-747fbfedf2b1",
  "d9738cd5-9685-47c4-9eab-e004c4d83776",
  "706557e0-8408-4b07-bcab-2968cf4c493e",
  "45a054f3-181d-4746-983d-12be5078e2f0",
  "38ab3806-883c-4868-9198-a1db96941d06",
  "6a165ed6-e6e5-4695-9aff-bd2cd51c4b1e",
  "c5d7e55b-3899-4297-8632-a5f6a186ac05",
  "25b3470e-e046-42f5-9b36-591d37e72d28",
].map(ASSET);

export type Reach = {
  tag: string;
  tc: "caution" | "route" | "plain";
  signal: string;
  lab: string;
  line: string;
  rtag: string;
  rc: "caution" | "route" | "plain";
  reply: string;
};

const DEFAULT_DATA: Reach[] = [
  {
    tag: "Scholarship",
    tc: "caution",
    signal: "Student applying for Scholarship Form",
    lab: "Voice · Question",
    line: "What is your annual family income?",
    rtag: "Confirmed",
    rc: "route",
    reply: "₹1,50,000 — saved locally & verified!",
  },
  {
    tag: "Bank KYC",
    tc: "route",
    signal: "First-time user opening Bank Account",
    lab: "Voice · Answer",
    line: "Speaking 10-digit mobile number…",
    rtag: "Valid",
    rc: "route",
    reply: "Number verified — moving to next step",
  },
  {
    tag: "ਪੰਜਾਬੀ",
    tc: "caution",
    signal: "Applicant switched to Punjabi voice",
    lab: "Voice · Readback",
    line: "ਤੁਹਾਡਾ ਪੂਰਾ ਨਾਮ ਕੀ ਹੈ?",
    rtag: "Confirmed",
    rc: "route",
    reply: "Answer repeated back & confirmed!",
  },
  {
    tag: "Pension",
    tc: "plain",
    signal: "Senior citizen filling Pension Support",
    lab: "Hands-Free",
    line: "Say confirm to continue…",
    rtag: "Complete",
    rc: "route",
    reply: "Completed hands-free in 3 minutes!",
  },
];

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Source+Serif+4:ital,opsz,wght@0,8..60,400..600;1,8..60,400..600&display=swap');
.rch-page{background:#f8f8fc;color:#24263a;min-height:100vh;font-family:Inter,ui-sans-serif,system-ui,sans-serif}
.rch-page,.rch-page *{box-sizing:border-box}
.rch{--base:#f6f5ff;--c1:#c4b6ff;--c2:#8ee1c1;--c3:#c6e4f1;--c4:#eef5ff;--ac:116,97,216;--route2:#5844c4;--tint:#f0edff;--rline:#dcd5fb;--route:rgb(var(--ac));--panel:#fff;--ink:#24263a;--ink2:#4d4f66;--muted:#6e7087;position:relative;width:100%;height:610px;min-height:560px;overflow:hidden;background:var(--base);color:var(--ink);-webkit-font-smoothing:antialiased;border-bottom:1px solid #e9e7f5}
.rch a{color:inherit;text-decoration:none}
.rch .bg{position:absolute;inset:0;overflow:hidden;background:var(--base)}
.rch .bg i{position:absolute;border-radius:50%;filter:blur(80px);opacity:.22;will-change:transform}
.rch .b1{left:-14%;top:46%;width:58%;height:84%;background:var(--c1);animation:rch-d1 24s ease-in-out infinite alternate}
.rch .b2{left:24%;top:56%;width:54%;height:76%;background:var(--c2);animation:rch-d2 28s ease-in-out infinite alternate}
.rch .b3{right:-16%;top:40%;width:56%;height:88%;background:var(--c3);animation:rch-d3 26s ease-in-out infinite alternate}
.rch .b4{left:52%;top:50%;width:26%;height:36%;background:var(--c4);animation:rch-d2 20s ease-in-out infinite alternate-reverse}
.rch .dome{position:absolute;left:-28%;right:-28%;top:-52%;height:112%;border-radius:50%;background:radial-gradient(closest-side,#fff 64%,rgba(255,255,255,.86) 78%,rgba(255,255,255,0) 100%)}
.rch .grain{position:absolute;inset:0;width:100%;height:100%;opacity:.05}
@keyframes rch-d1{to{transform:translate(9%,-7%) scale(1.08)}}
@keyframes rch-d2{to{transform:translate(-8%,-5%) scale(1.1)}}
@keyframes rch-d3{to{transform:translate(-7%,6%) scale(1.06)}}
.rch .fx{position:absolute;z-index:3;left:0;top:0;width:100%;height:100%;pointer-events:none}
.rch-nav{position:absolute;z-index:10;top:0;left:0;right:0;height:64px;background:rgba(255,255,255,.78);backdrop-filter:blur(12px);border-bottom:1px solid rgba(55,53,47,.07)}
.rch-nav-in{max-width:1200px;height:100%;margin:0 auto;padding:0 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.rch-brand{display:inline-flex;align-items:center;gap:8px;font-size:19px;font-weight:800;letter-spacing:-.02em;color:#24263a;background:transparent;border:0;padding:0;cursor:pointer}
.rch-brandbadge{width:30px;height:30px;border-radius:9px;background:#7461d8;color:#fff;display:grid;place-items:center}
.rch-links{display:flex;gap:8px;align-items:center}
.rch-links button{border:0;background:transparent;color:#4d4f66;font-size:13.5px;font-weight:600;padding:7px 11px;border-radius:8px;cursor:pointer;transition:background .15s,color .15s}
.rch-links button:hover{background:#f0edff;color:#5844c4}
.rch-acts{display:flex;align-items:center;gap:8px}
.rch-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:38px;padding:0 15px;border-radius:10px;border:1px solid rgba(55,53,47,.14);background:#fff;color:#24263a;font-size:13.5px;font-weight:600;cursor:pointer;transition:background .2s,transform .2s,box-shadow .2s}
.rch-btn:hover{background:#f7f6ff;transform:translateY(-1px)}
.rch-btn.ghost{border-color:transparent;background:transparent;color:#4d4f66}
.rch-btn.ghost:hover{background:#f0edff;color:#5844c4}
.rch-btn.pri{border-color:transparent;background:#7461d8;color:#fff;box-shadow:0 8px 20px -8px rgba(116,97,216,.7)}
.rch-btn.pri:hover{background:#5844c4}
.rch-hero{position:absolute;z-index:6;left:0;right:0;top:84px;text-align:center;padding:0 20px;display:block}
.rch .kick{display:inline-flex;align-items:center;gap:8px;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--ink2);background:#fff;border:1px solid #eae7f8;padding:5px 12px;border-radius:999px}
.rch .kick i{width:6px;height:6px;border-radius:50%;background:var(--route);box-shadow:0 0 0 4px rgba(var(--ac),.16)}
.rch-hero h1{margin:12px 0 0;font-family:"Source Serif 4",ui-serif,Georgia,serif;font-size:clamp(34px,4.2vw,54px);line-height:1.05;letter-spacing:-1.4px;font-weight:400;color:#24263a}
.rch-hero h1 .w{display:inline-block}
.rch-hero h1 em{font-style:italic;color:var(--route)}
.rch .ph{position:relative;white-space:nowrap}
.rch .ph::after{content:"";position:absolute;z-index:-1;left:-.04em;right:-.04em;bottom:.09em;height:.3em;border-radius:.08em;background:var(--rline);transform:scaleX(0);transform-origin:0 50%;opacity:0}
.rch .ph.hit::after{animation:rch-mark 1.8s cubic-bezier(.5,0,.2,1)}
.rch .ph.lit::after{transform:none;opacity:1}
@keyframes rch-mark{0%{transform:scaleX(0);opacity:1}28%{transform:scaleX(1);opacity:1}76%{transform:scaleX(1);opacity:1}100%{transform:scaleX(1);opacity:0}}
.rch-lead{max-width:620px;margin:10px auto 0;font-size:14.5px;line-height:1.55;color:var(--muted)}
.rch-ctas{display:flex;justify-content:center;gap:10px;margin-top:16px;flex-wrap:wrap}
.rch-ctas .rch-btn{height:42px;padding:0 18px;border-radius:11px}
.rch .beacon{position:absolute;z-index:5;left:50%;top:276px;width:54px;height:54px;margin-left:-27px}
.rch .btile{width:100%;height:100%;border-radius:16px;background:var(--route);color:#fff;display:grid;place-items:center;box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 0 0 6px rgba(255,255,255,.72),0 0 0 7px rgba(var(--ac),.16),0 16px 30px -12px rgba(var(--ac),.7)}
.rch .compose{position:absolute;z-index:5;left:50%;top:340px;pointer-events:none}
.rch .cen{position:absolute;left:0;top:0;transform:translateX(-50%);width:max-content}
.rch .cbox{display:flex;align-items:center;gap:8px;height:28px;padding:0 12px 0 5px;border-radius:999px;background:rgba(255,255,255,.94);border:1px solid rgba(55,53,47,.08);box-shadow:0 14px 30px -14px rgba(30,40,35,.4);font-size:12.5px;white-space:nowrap;transform:scale(0);transform-origin:50% 0}
.rch .cbox .lab{height:18px;padding:0 7px;border-radius:999px;background:var(--tint);color:var(--route2);font:500 10.5px/18px "JetBrains Mono",ui-monospace,monospace}
.rch .caret{width:1.5px;height:13px;margin-left:-5px;background:var(--route);animation:rch-blink 1s steps(1) infinite}
@keyframes rch-blink{50%{opacity:0}}
.rch .crowd{position:absolute;z-index:2;left:0;right:0;top:372px;height:236px;pointer-events:none}
.rch .pw{position:absolute;left:0}
.rch .pe{width:100%;height:100%;will-change:transform;transform-origin:50% 88%}
.rch .hp{position:relative;width:100%;height:100%}
.rch .pw img{display:block;width:100%;height:100%;transition:filter .45s,transform .5s cubic-bezier(.3,1.6,.5,1)}
.rch .ok{position:absolute;left:64%;top:8%;width:22px;height:22px;border-radius:50%;background:var(--route);box-shadow:0 0 0 2.5px #fff,0 6px 12px -4px rgba(var(--ac),.6);display:grid;place-items:center;transform:scale(0);transition:transform .45s cubic-bezier(.3,1.7,.5,1)}
.rch .ok svg{width:12px;height:12px}
.rch .pw.done .ok{transform:scale(1)}
.rch .tip{position:absolute;z-index:4;left:0;top:0;pointer-events:none;will-change:transform}
.rch .tip .cen{top:auto;bottom:0}
.rch .tbox{position:relative;display:flex;align-items:center;gap:8px;height:34px;padding:0 12px 0 7px;border-radius:11px;background:var(--panel);border:1px solid rgba(55,53,47,.08);box-shadow:0 16px 34px -16px rgba(30,40,35,.4),0 2px 6px -2px rgba(30,40,35,.12);font-size:12px;font-weight:600;white-space:nowrap;transform:scale(0);transform-origin:50% 100%}
.rch .tbox::after{content:"";position:absolute;left:50%;bottom:-5px;width:9px;height:9px;margin-left:-5px;background:var(--panel);border-right:1px solid rgba(55,53,47,.08);border-bottom:1px solid rgba(55,53,47,.08);transform:rotate(45deg)}
.rch .tbox.reply{font-weight:500}
.rch .tg{display:inline-flex;align-items:center;height:20px;padding:0 6px;border-radius:6px;font-size:10.5px;font-weight:600}
.rch .tg.caution{color:#7a5a12;background:#fbf3db}
.rch .tg.route{color:rgb(28,107,58);background:rgb(219,237,219)}
.rch .tg.plain{color:rgb(75,74,71);background:rgb(239,239,237)}

.rch-features{max-width:1160px;margin:0 auto;padding:42px 20px 56px}
.rch-fhead{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:22px;flex-wrap:wrap}
.rch-fhead span{font-size:11px;font-weight:800;letter-spacing:.12em;color:#7461d8;text-transform:uppercase}
.rch-fhead h2{margin:6px 0 4px;font-size:24px;font-weight:800;letter-spacing:-.5px;color:#24263a}
.rch-fhead p{margin:0;font-size:13.5px;color:#6e7087}
.rch-fgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
.rch-fcard{background:#fff;border:1px solid #ebe9f5;border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:10px;transition:transform .2s,border-color .2s,box-shadow .2s}
.rch-fcard:hover{transform:translateY(-2px);border-color:#c9c0f2;box-shadow:0 12px 28px #2f285e0d}
.rch-ficon{width:40px;height:40px;border-radius:11px;background:#f0edff;color:#7461d8;display:grid;place-items:center}
.rch-fcard h3{margin:0;font-size:15.5px;font-weight:700;color:#24263a}
.rch-fcard p{margin:0;font-size:13px;line-height:1.55;color:#6e7087;flex:1}
.rch-fcard .rch-flink{align-self:flex-start;border:0;background:transparent;padding:4px 0;color:#6350c9;font-size:12.5px;font-weight:700;display:inline-flex;align-items:center;gap:5px;cursor:pointer}
.rch-langchips{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.rch-langchips button{border:1px solid #e7e5f4;background:#faf9ff;color:#3d3f56;border-radius:999px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;transition:.15s}
.rch-langchips button:hover{border-color:#7461d8;background:#7461d8;color:#fff}

@media (max-width:860px){.rch-links{display:none}.rch-fgrid{grid-template-columns:1fr}.rch{height:560px;min-height:540px}.rch .beacon{top:268px}.rch .compose{top:330px}.rch .crowd{top:358px;height:200px}}
@media (prefers-reduced-motion:reduce){.rch *{animation:none!important;transition:none!important}}
`;

export interface ColdEmailCrowdHeroProps {
  brand?: string;
  data?: Reach[];
  className?: string;
  subtitle?: string;
  startLabel?: string;
  demoLabel?: string;
  onStartForm?: () => void;
  onDemoFill?: () => void;
  onOpenWorkspace?: () => void;
  onOpenVoice?: () => void;
  onSelectLang?: (lang: "en" | "hi" | "pa" | "mr" | "bn" | "ta") => void;
  onOpenLogin?: () => void;
  userName?: string;
}

export function ColdEmailCrowdHero({
  brand = "Orvya",
  data = DEFAULT_DATA,
  className = "",
  subtitle,
  startLabel = "Start a form",
  demoLabel = "Live Demo",
  onStartForm,
  onDemoFill,
  onOpenWorkspace,
  onOpenVoice,
  onSelectLang,
  onOpenLogin,
  userName,
}: ColdEmailCrowdHeroProps) {
  const ref = useRef<HTMLDivElement>(null);
  const featuresRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const $ = (s: string) => root.querySelector(s) as HTMLElement;
    const frozen = !!navigator.webdriver || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const A: typeof animate | null = frozen ? null : animate;
    let seed = frozen ? 11 : (Math.random() * 1e9) | 0;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

    const fx = $(".fx") as HTMLCanvasElement;
    const g = fx.getContext("2d")!;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let W = root.clientWidth;
    let H = root.clientHeight;
    const size = () => {
      W = root.clientWidth;
      H = root.clientHeight;
      fx.width = W * dpr;
      fx.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(root);

    const AC = getComputedStyle(root).getPropertyValue("--ac").trim() || "116,97,216";
    const COL = `rgb(${AC})`;
    const al = (o: number) => `rgba(${AC},${o})`;
    const BY = 303;
    const TOP = 372;
    const BH = 236;

    const crowd = $(".crowd");
    const P: any[] = [];
    crowd.innerHTML = "";
    const fade = (p: any) =>
      `blur(${Math.max(0, (74 - p.t) * 0.045).toFixed(2)}px) contrast(${(0.36 + 0.3 * p.depth).toFixed(2)}) brightness(${(1 / (0.68 + 0.15 * p.depth)).toFixed(2)})`;

    function place(p: any, anywhere: boolean) {
      p.t = 31 + rnd() * 54;
      p.depth = (p.t - 31) / 54;
      p.w = 104 + (p.t - 31.8) * 1.75;
      p.h = p.w * 1.35;
      p.dir = rnd() < 0.5 ? 1 : -1;
      p.speed = 108 / (12 + rnd() * 26);
      p.x = anywhere ? -4 + rnd() * 108 : p.dir > 0 ? -10 : 110;
      p.v = 1;
      p.state = "walk";
      p.reached = false;
      p.ph = rnd() * 6.283;
      p.f = 1.5 + p.speed * 0.22;
      p.bob = 0;
      p.px = (p.x / 100) * W;
      p.el.className = "pw";
      p.el.style.cssText = `top:${p.t.toFixed(2)}%;width:${p.w.toFixed(1)}px;height:${p.h.toFixed(1)}px;z-index:${p.t | 0}`;
      p.img.src = PEEPS[(rnd() * PEEPS.length) | 0];
      p.img.style.filter = fade(p);
      p.img.style.transform = `scaleX(${p.dir})`;
    }

    for (let i = 0; i < 34; i++) {
      const el = document.createElement("div");
      el.innerHTML =
        '<div class="pe"><div class="hp"><img alt="" draggable="false" decoding="async"><i class="ok"><svg viewBox="0 0 24 24"><path fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg></i></div></div>';
      crowd.appendChild(el);
      const p = {
        el,
        pe: el.firstChild as HTMLElement,
        hp: el.firstChild!.firstChild as HTMLElement,
        img: el.querySelector("img")!,
      };
      place(p, true);
      P.push(p);
    }
    const head = (p: any) => [p.px, TOP + (BH * p.t) / 100 - p.h / 2 + p.h * 0.3 + p.bob];

    const S: any[] = [0, 1, 2].map(() => {
      const tip = document.createElement("div");
      tip.className = "tip";
      tip.innerHTML = '<div class="cen"><div class="tbox"></div></div>';
      root.appendChild(tip);
      return { tip, box: tip.querySelector(".tbox"), p: null };
    });
    const btile = $(".btile");
    const cbox = $(".cbox");
    const clab = $(".cbox .lab");
    const ctxt = $(".cbox .txt");
    let comp: any = null;

    const pop = (el: HTMLElement, on: boolean) => {
      if (A)
        A(
          el,
          { scale: on ? [0, 1] : [1, 0], opacity: on ? [0, 1] : [1, 0] },
          on ? { type: "spring", stiffness: 420, damping: 22 } : { duration: 0.2 }
        );
      else {
        el.style.transform = `scale(${on ? 1 : 0})`;
        el.style.opacity = on ? "1" : "0";
      }
    };
    const flip = (s: any) => {
      const d = s.d;
      const set = () => {
        s.box.className = "tbox reply";
        s.box.innerHTML = `<span class="tg ${d.rc}">${d.rtag}</span>“${d.reply}”`;
      };
      if (A)
        A(s.box, { rotateX: [0, 90] }, { duration: 0.14, ease: "easeIn" }).then(() => {
          set();
          A(s.box, { rotateX: [-90, 0] }, { type: "spring", stiffness: 480, damping: 20 });
        });
      else set();
    };
    const hop = (p: any) => {
      if (A) A(p.hp, { y: [0, -22, 0], scale: [1, 1.06, 1] }, { duration: 0.6, ease: [0.3, 0, 0.3, 1] });
    };
    const bump = (k: number) => {
      if (A) A(btile, { scale: [1, k, 1] }, { duration: 0.45, ease: [0.3, 0, 0.2, 1] });
    };
    const hit = (c: string) => {
      if (frozen) return;
      const e = $("." + c);
      if (!e) return;
      e.classList.remove("hit");
      void e.offsetWidth;
      e.classList.add("hit");
    };

    let side = 1;
    let di = 0;
    let nextAt = 0.6;
    function pick() {
      const act = S.filter((s) => s.p).map((s) => s.p.px);
      const cx = W / 2;
      const ok = (p: any) => {
        if (p.state !== "walk" || p.reached || p.t < 47) return false;
        const f = p.px + ((p.dir * p.speed) / 100) * W * 2.4;
        return (
          p.px > W * 0.13 &&
          p.px < W * 0.87 &&
          f > W * 0.1 &&
          f < W * 0.9 &&
          Math.abs(p.px - cx) > 100 &&
          act.every((a) => Math.abs(a - p.px) > 300)
        );
      };
      let c = P.filter(ok);
      const pref = c.filter((p) => (p.px - cx) * side > 0);
      if (pref.length) c = pref;
      if (!c.length) return null;
      side = -side;
      return c[(rnd() * c.length) | 0];
    }

    function startReach(now: number) {
      const s = S.find((item) => !item.p);
      if (!s) {
        nextAt = now + 0.2;
        return;
      }
      const p = pick();
      if (!p) {
        nextAt = now + 0.3;
        return;
      }
      s.p = p;
      s.d = data[di++ % data.length];
      s.t0 = now;
      s.st = 0;
      s.ly = 0;
      nextAt = now + 2.4;
      p.state = "locked";
      p.el.style.zIndex = 200;
      p.img.style.filter = "none";
      p.img.style.transform = `scaleX(${p.dir}) scale(1.07)`;
    }

    const envelope = (x: number, y: number, rot: number, sc: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(sc, sc);
      g.globalAlpha = 1;
      g.setLineDash([]);
      g.shadowColor = al(0.55);
      g.shadowBlur = 16;
      g.fillStyle = "#fff";
      g.strokeStyle = COL;
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      g.roundRect(-15, -10.5, 30, 21, 4);
      g.fill();
      g.shadowBlur = 0;
      g.stroke();
      g.beginPath();
      g.moveTo(-12.5, -7.5);
      g.lineTo(0, 2.5);
      g.lineTo(12.5, -7.5);
      g.stroke();
      g.restore();
    };

    function drawReach(s: any, a: number, now: number, hx: number, hy: number) {
      const p = s.p;
      const P0 = [W / 2, BY];
      const P1 = [(P0[0] + hx) / 2, Math.min(BY, hy) - (26 + Math.abs(hx - P0[0]) * 0.07)];
      const B = (u: number) => {
        const v = 1 - u;
        return [
          v * v * P0[0] + 2 * v * u * P1[0] + u * u * hx,
          v * v * P0[1] + 2 * v * u * P1[1] + u * u * hy,
        ];
      };
      const seg = (u0: number, u1: number, n: number) => {
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const q = B(u0 + ((u1 - u0) * i) / n);
          i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]);
        }
        g.stroke();
      };
      g.strokeStyle = COL;
      g.lineCap = "round";
      if (a < 3.75) {
        const R = p.w * 0.27;
        const k = Math.min(1, a / 0.5);
        const e = 1 - Math.pow(1 - k, 3);
        g.save();
        g.translate(hx, hy);
        g.rotate(now * 1.2);
        g.globalAlpha = 0.9 * k;
        g.lineWidth = 2;
        g.setLineDash([R * 0.5, R * 0.285]);
        g.beginPath();
        g.arc(0, 0, R * (2.2 - 1.2 * e), 0, 6.2832);
        g.stroke();
        g.restore();
      }
      if (a < 6.2) {
        g.save();
        g.lineWidth = 1.2;
        if (a < 3.75) {
          g.globalAlpha = 0.55;
          g.setLineDash([3, 6]);
          g.lineDashOffset = -now * 24;
          seg(0, Math.min(1, a / 0.6), 28);
        } else {
          g.globalAlpha = 0.35 * Math.min(1, (6.2 - a) / 0.4);
          seg(0, 1, 28);
        }
        g.restore();
      }
      if (a >= 2.9 && a < 3.75) {
        const u = ease((a - 2.9) / 0.85);
        g.save();
        g.shadowColor = al(0.8);
        g.shadowBlur = 14;
        for (let i = 0; i < 14; i++) {
          const u1 = u - (0.46 * i) / 14;
          const u0 = u - (0.46 * (i + 1)) / 14;
          if (u1 <= 0) break;
          const f = 1 - i / 14;
          g.globalAlpha = f * 0.22;
          g.lineWidth = 16 * f;
          seg(Math.max(0, u0), u1, 3);
          g.globalAlpha = f * 0.95;
          g.lineWidth = 6 * f + 1;
          seg(Math.max(0, u0), u1, 3);
        }
        g.restore();
        const q = B(u);
        const q2 = B(Math.min(1, u + 0.02));
        const dx = q2[0] - q[0];
        envelope(
          q[0],
          q[1],
          Math.atan2(q2[1] - q[1], Math.abs(dx) || 1e-6) * (dx >= 0 ? 1 : -1) * 0.6,
          Math.min(1, (a - 2.9) / 0.15)
        );
      }
      if (a >= 3.75 && a < 4.4) {
        const k = (a - 3.75) / 0.65;
        const e = 1 - Math.pow(1 - k, 3);
        g.save();
        g.globalAlpha = 1 - k;
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(hx, hy, p.w * 0.2 + e * p.w * 0.32, 0, 6.2832);
        g.stroke();
        g.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const an = (i / 10) * 6.2832 + s.t0;
          const r0 = p.w * 0.3 + e * p.w * 0.22;
          const r1 = r0 + 12 * (1 - k);
          g.beginPath();
          g.moveTo(hx + Math.cos(an) * r0, hy + Math.sin(an) * r0);
          g.lineTo(hx + Math.cos(an) * r1, hy + Math.sin(an) * r1);
          g.stroke();
        }
        g.restore();
      }
      if (a >= 5.3 && a < 6) {
        const u = 1 - ease((a - 5.3) / 0.7);
        g.save();
        for (let i = 0; i < 8; i++) {
          const u0 = u + (0.22 * i) / 8;
          const u1 = u + (0.22 * (i + 1)) / 8;
          if (u0 >= 1) break;
          g.globalAlpha = (1 - i / 8) * 0.7;
          g.lineWidth = 3 * (1 - i / 10);
          seg(u0, Math.min(1, u1), 3);
        }
        const q = B(u);
        g.globalAlpha = 1;
        g.shadowColor = al(0.8);
        g.shadowBlur = 12;
        g.fillStyle = COL;
        g.beginPath();
        g.arc(q[0], q[1], 6, 0, 6.2832);
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(q[0], q[1], 2.4, 0, 6.2832);
        g.fill();
        g.restore();
      }
    }

    let mx = 0;
    let tmx = 0;
    const onMove = (e: PointerEvent) => {
      tmx = (e.clientX - root.getBoundingClientRect().left) / W - 0.5;
    };
    addEventListener("pointermove", onMove);

    function tick(now: number, dt: number, draw: boolean) {
      mx += (tmx - mx) * Math.min(1, dt * 4);
      for (const p of P) {
        const tv = p.state === "walk" ? 1 : p.state === "locked" ? 0.45 : 0;
        p.v += (tv - p.v) * Math.min(1, dt * 5);
        p.x += p.dir * p.speed * p.v * dt;
        if ((p.x > 111 || p.x < -11) && p.state === "walk") place(p, false);
        const s = Math.sin(now * Math.PI * p.f + p.ph);
        p.bob = -Math.abs(s) * (1.5 + 2.5 * p.depth) * p.v;
        p.px = (p.x / 100) * W - mx * p.depth * W * 0.02;
        if (draw)
          p.pe.style.transform = `translate3d(${(p.px - p.w / 2).toFixed(1)}px,${(-p.h / 2 + p.bob).toFixed(1)}px,0) rotate(${(s * 0.7 * p.v).toFixed(2)}deg)`;
      }
      if (now >= nextAt) startReach(now);
      if (draw) g.clearRect(0, 0, W, H);
      for (const s of S) {
        if (!s.p) continue;
        const a = now - s.t0;
        const p = s.p;
        const d = s.d;
        if (s.st < 1 && a >= 0.9) {
          s.st = 1;
          s.box.className = "tbox";
          s.box.innerHTML = `<span class="tg ${d.tc}">${d.tag}</span>${d.signal}`;
          pop(s.box, true);
        }
        if (s.st < 2 && a >= 1.8) {
          s.st = 2;
          comp = { d, t0: now, n: -1 };
          clab.textContent = d.lab;
          ctxt.textContent = "";
          pop(cbox, true);
        }
        if (s.st < 3 && a >= 2.9) {
          s.st = 3;
          if (comp && comp.d === d) {
            pop(cbox, false);
            comp = null;
          }
          bump(1.16);
          hit("p1");
        }
        if (s.st < 4 && a >= 3.75) {
          s.st = 4;
          p.state = "read";
          p.reached = true;
          p.img.style.filter = `drop-shadow(0 0 14px ${al(0.6)})`;
          hop(p);
        }
        if (s.st < 5 && a >= 4.45) {
          s.st = 5;
          flip(s);
          hit("p2");
        }
        if (s.st < 6 && a >= 6) {
          s.st = 6;
          bump(1.1);
          p.el.classList.add("done");
        }
        if (s.st < 7 && a >= 6.7) {
          s.st = 7;
          pop(s.box, false);
          p.state = "walk";
          p.el.style.zIndex = p.t | 0;
          p.img.style.transform = `scaleX(${p.dir})`;
          p.img.style.filter = `drop-shadow(0 0 8px ${al(0.45)})`;
        }
        if (a >= 7.1) {
          s.p = null;
          continue;
        }
        if (draw) {
          const [hx, hy] = head(p);
          s.hx = hx;
          s.ty = hy - p.h * 0.21 - 14;
          let lift = 0;
          for (const o of S)
            if (o !== s && o.p && o.t0 < s.t0 && Math.abs(o.hx - hx) < 330 && Math.abs(o.ty - s.ty) < 44)
              lift = -44;
          s.ly += (lift - s.ly) * Math.min(1, dt * 8);
          s.tip.style.transform = `translate(${hx.toFixed(1)}px,${(s.ty + s.ly).toFixed(1)}px)`;
          drawReach(s, a, now, hx, hy);
        }
      }
      if (comp) {
        const L = comp.d.line;
        const n = Math.ceil(Math.min(1, (now - comp.t0) / 0.8) * L.length);
        if (n !== comp.n) {
          comp.n = n;
          ctxt.textContent = L.slice(0, n);
        }
      }
    }

    let raf = 0;
    if (frozen) {
      let i = 0;
      for (; i < 1500; i++) {
        tick(i / 60, 1 / 60, false);
        if (i > 420 && S.filter((s) => s.p).length > 1 && S.some((s) => s.p && i / 60 - s.t0 > 3.32 && i / 60 - s.t0 < 3.4))
          break;
      }
      tick(i / 60, 0, true);
      $(".p1")?.classList.add("lit");
    } else {
      animate(
        root.querySelectorAll("h1 .w"),
        { opacity: [0, 1], y: [22, 0], filter: ["blur(8px)", "blur(0px)"] },
        { duration: 0.75, ease: [0.2, 0.7, 0.2, 1], delay: stagger(0.06) }
      );
      animate(
        root.querySelectorAll(".kick,.rch-lead,.rch-ctas"),
        { opacity: [0, 1], y: [12, 0] },
        { duration: 0.65, ease: [0.2, 0.7, 0.2, 1], delay: stagger(0.08, { startDelay: 0.15 }) }
      );
      animate(btile, { scale: [0, 1] }, { type: "spring", stiffness: 300, damping: 16, delay: 0.4 });
      animate(crowd, { opacity: [0, 1] }, { duration: 0.8 });
      let last = performance.now();
      let now = 0;
      const loop = (ms: number) => {
        const dt = Math.min(0.25, Math.max(0, (ms - last) / 1000));
        last = ms;
        now += dt;
        tick(now, dt, true);
        raf = requestAnimationFrame(loop);
      };
      loop(last);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener("pointermove", onMove);
      S.forEach((s) => s.tip.remove());
      crowd.innerHTML = "";
    };
  }, [data]);

  const scrollToFeatures = () => {
    featuresRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className={`rch-page ${className}`}>
      <style>{CSS}</style>
      <div ref={ref} className="rch">
        <div className="bg" aria-hidden="true">
          <i className="b1" />
          <i className="b2" />
          <i className="b3" />
          <i className="b4" />
          <div className="dome" />
          <svg className="grain">
            <filter id="rch-n">
              <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves={2} stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <rect width="100%" height="100%" filter="url(#rch-n)" />
          </svg>
        </div>

        <nav className="rch-nav" aria-label="Landing navigation">
          <div className="rch-nav-in">
            <button type="button" className="rch-brand" onClick={onOpenWorkspace}>
              <span className="rch-brandbadge">
                <AudioLines size={17} />
              </span>
              {brand}
            </button>
            <div className="rch-links">
              <button type="button" onClick={onStartForm}>
                Forms
              </button>
              <button type="button" onClick={onOpenVoice || scrollToFeatures}>
                Voice Assistant
              </button>
              <button type="button" onClick={scrollToFeatures}>
                6 Languages
              </button>
              <button type="button" onClick={onDemoFill}>
                {demoLabel}
              </button>
            </div>
            <div className="rch-acts">
              <button type="button" className="rch-btn ghost" onClick={onOpenLogin}>
                {userName ? `Hi, ${userName}` : "Login"}
              </button>
              <button type="button" className="rch-btn" onClick={onOpenWorkspace}>
                Open Workspace
              </button>
              <button type="button" className="rch-btn pri" onClick={onStartForm}>
                {startLabel}
              </button>
            </div>
          </div>
        </nav>

        <div className="rch-hero">
          <span className="kick">
            <i />
            Voice-Powered Accessibility
          </span>
          <h1>
            <span className="ph p1">
              <span className="w">Forms,</span> <span className="w">made</span>
            </span>{" "}
            <span className="ph p2">
              <em>
                <span className="w">effortless.</span>
              </em>
            </span>
          </h1>
          <p className="rch-lead">
            {subtitle ||
              `${brand} reads every question aloud in 6 languages, listens to your spoken answers, repeats them back, and keeps all private details on your device.`}
          </p>
          <div className="rch-ctas">
            <button type="button" className="rch-btn pri" onClick={onStartForm}>
              {startLabel} <ChevronRight size={16} />
            </button>
            <button type="button" className="rch-btn" onClick={onDemoFill}>
              <Wand2 size={15} /> {demoLabel}
            </button>
          </div>
        </div>

        <div className="crowd" aria-hidden="true" />
        <canvas className="fx" aria-hidden="true" />
        <div className="beacon" aria-hidden="true">
          <div className="btile">
            <AudioLines size={22} />
          </div>
        </div>
        <div className="compose" aria-hidden="true">
          <div className="cen">
            <div className="cbox">
              <span className="lab" />
              <span className="txt" />
              <i className="caret" />
            </div>
          </div>
        </div>
      </div>

      <section ref={featuresRef} className="rch-features">
        <div className="rch-fhead">
          <div>
            <span>WHAT ORVYA DOES</span>
            <h2>Built for independent, voice-guided form completion</h2>
            <p>Explore the key features below or jump straight into any form.</p>
          </div>
          <button type="button" className="rch-btn pri" onClick={onOpenWorkspace}>
            Open Dashboard <ChevronRight size={15} />
          </button>
        </div>

        <div className="rch-fgrid">
          <article className="rch-fcard">
            <div className="rch-ficon">
              <Mic size={20} />
            </div>
            <h3>Interactive Mic & Hands-Free</h3>
            <p>
              Real-time voice waveform, live interim transcription, voice commands (“next”, “repeat”, “back”), and Hands-Free Auto-Pilot mode.
            </p>
            <button type="button" className="rch-flink" onClick={onOpenVoice || onStartForm}>
              Try Voice Assistant <ChevronRight size={14} />
            </button>
          </article>

          <article className="rch-fcard">
            <div className="rch-ficon">
              <Languages size={20} />
            </div>
            <h3>6 Indian Languages</h3>
            <p>
              Questions, spoken validation errors, and answer readbacks work across 6 languages with smart Punjabi speech fallback.
            </p>
            <div className="rch-langchips">
              {(
                [
                  ["en", "English"],
                  ["hi", "हिन्दी"],
                  ["pa", "ਪੰਜਾਬੀ"],
                  ["mr", "मराठी"],
                  ["bn", "বাংলা"],
                  ["ta", "தமிழ்"],
                ] as const
              ).map(([code, label]) => (
                <button key={code} type="button" onClick={() => onSelectLang?.(code)}>
                  {label}
                </button>
              ))}
            </div>
          </article>

          <article className="rch-fcard">
            <div className="rch-ficon">
              <FileText size={20} />
            </div>
            <h3>6 Real-World Forms</h3>
            <p>
              Scholarship, Student Registration, Certificate Request, Bank Account Opening, Ration & Welfare Card, and Senior Pension Support.
            </p>
            <button type="button" className="rch-flink" onClick={onStartForm}>
              Browse all forms <ChevronRight size={14} />
            </button>
          </article>

          <article className="rch-fcard">
            <div className="rch-ficon">
              <Sparkles size={20} />
            </div>
            <h3>Confirm & Correct Loop</h3>
            <p>
              Orvya repeats each answer aloud, formats spoken dates and emails, and lets you edit any single field without restarting.
            </p>
            <button type="button" className="rch-flink" onClick={onDemoFill}>
              Run Live Demo <ChevronRight size={14} />
            </button>
          </article>

          <article className="rch-fcard">
            <div className="rch-ficon">
              <FileCheck2 size={20} />
            </div>
            <h3>Document Reviewer</h3>
            <p>
              Attach images or PDFs locally, zoom/rotate to inspect them, track readiness, and download or print your summary.
            </p>
            <button type="button" className="rch-flink" onClick={onDemoFill}>
              Preview in Demo <ChevronRight size={14} />
            </button>
          </article>

          <article className="rch-fcard">
            <div className="rch-ficon">
              <ShieldCheck size={20} />
            </div>
            <h3>100% Local & Accessible</h3>
            <p>
              All answers stay in your browser. Includes Large/XL text scale, High-Contrast mode, and quick-tap chips for noisy places.
            </p>
            <button type="button" className="rch-flink" onClick={onOpenWorkspace}>
              Open Workspace <ChevronRight size={14} />
            </button>
          </article>
        </div>
      </section>
    </div>
  );
}

export default ColdEmailCrowdHero;
