// 排行榜頒獎台的小零件（2026/11/25 改版階段 2）：SVG 皇冠、名次圓牌、彩帶碎片。圖示都不畫臉。

// 金色皇冠
export function CrownSvg({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 36" className={className ?? "h-7 w-9"} aria-hidden>
      <path d="M6 30 4 9l10 8 10-14 10 14 10-8-2 21z" fill="#FFC21A" stroke="#D99A00" strokeWidth={2.4} strokeLinejoin="round" />
      <rect x={6} y={27} width={36} height={6} rx={3} fill="#EE6A2A" />
      <circle cx={4} cy={8} r={3} fill="#FFC21A" stroke="#D99A00" strokeWidth={1.5} />
      <circle cx={24} cy={3.5} r={3} fill="#E5484D" />
      <circle cx={44} cy={8} r={3} fill="#FFC21A" stroke="#D99A00" strokeWidth={1.5} />
    </svg>
  );
}

const COIN = {
  gold: { bg: "#F2A900", ring: "#FFE27A" },
  silver: { bg: "#8E9BB0", ring: "#E7ECF3" },
  bronze: { bg: "#B8642C", ring: "#FFD2AE" },
} as const;

// 名次圓牌：金銀銅底＋白色數字（數字是文字，用白色）
export function PlaceCoin({ place, tone, big }: { place: number; tone: keyof typeof COIN; big?: boolean }) {
  const c = COIN[tone];
  return (
    <span
      className={`flex items-center justify-center rounded-full font-game font-bold text-white ${big ? "size-12 text-3xl" : "size-10 text-2xl"}`}
      style={{ background: c.bg, boxShadow: `0 0 0 3px ${c.ring}, 0 4px 10px -4px rgb(0 0 0 / 0.35)` }}
    >
      {place}
    </span>
  );
}

// 彩帶碎片：幾片小色塊斜斜飄著（減少動態效果時不動）
const BITS = [
  { l: "8%", t: "-6px", c: "#EE6A2A", r: -20, d: "0s" },
  { l: "22%", t: "-14px", c: "#FFC21A", r: 25, d: ".6s" },
  { l: "40%", t: "-4px", c: "#3F8FDB", r: -35, d: "1.1s" },
  { l: "62%", t: "-12px", c: "#E5484D", r: 15, d: ".3s" },
  { l: "80%", t: "-6px", c: "#34C38F", r: -10, d: ".9s" },
  { l: "92%", t: "-16px", c: "#FFC21A", r: 40, d: "1.4s" },
];
export function ConfettiBits({ className }: { className?: string }) {
  return (
    <span className={`pointer-events-none absolute inset-x-0 top-0 ${className ?? ""}`} aria-hidden>
      {BITS.map((b, i) => (
        <span key={i} className="confetti-bit absolute h-2.5 w-1.5 rounded-[2px]" style={{ left: b.l, top: b.t, background: b.c, rotate: `${b.r}deg`, animationDelay: b.d }} />
      ))}
    </span>
  );
}
