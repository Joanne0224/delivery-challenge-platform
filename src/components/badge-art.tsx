// 徽章圖（2026/11/25）：全部 SVG，不載入圖片；圖示都不畫臉；深藍只用在文字（輪胎、時鐘框用深咖啡）
import type { ReactNode } from "react";
import type { BadgeArt } from "@/lib/badges";

type Pal = { main: string; dark: string; inner: string; ribbon: string };
type Shape = "circle" | "hexagon" | "shield" | "sunburst" | "star" | "laurel" | "rounded";

const BROWN = "#4A3A33";
const LOCK: Pal = { main: "#E6DFD2", dark: "#CFC6B6", inner: "#F4EFE6", ribbon: "#D3CABA" };
const C = { x: 50, y: 46 };

const ART: Record<BadgeArt, { shape: Shape; pal: Pal; icon: ReactNode }> = {
  "first-trip": { shape: "circle", pal: { main: "#EE6A2A", dark: "#C2501C", inner: "#FFE3D0", ribbon: "#C2501C" }, icon: <Scooter /> },
  bolt: { shape: "hexagon", pal: { main: "#FFC21A", dark: "#D99A00", inner: "#FFF1C2", ribbon: "#D99A00" }, icon: <Bolt x={0} /> },
  gift: { shape: "shield", pal: { main: "#3F8FDB", dark: "#256DB3", inner: "#DCEBFA", ribbon: "#256DB3" }, icon: <Gift /> },
  flame: { shape: "sunburst", pal: { main: "#E5532D", dark: "#B23A1F", inner: "#FFE1D6", ribbon: "#B23A1F" }, icon: <Flame outer="#EE6A2A" core="#FFC21A" /> },
  crown: { shape: "laurel", pal: { main: "#F2B705", dark: "#C98F00", inner: "#FFF3B8", ribbon: "#E06A1F" }, icon: <Crown /> },
  clock: { shape: "circle", pal: { main: "#4FB3E8", dark: "#2B7BC8", inner: "#FFFFFF", ribbon: "#5C86B8" }, icon: <Clock /> },
  calendar: { shape: "rounded", pal: { main: "#3DBB6E", dark: "#24894B", inner: "#E3F6EA", ribbon: "#24894B" }, icon: <Calendar /> },
  "king-start": { shape: "circle", pal: { main: "#34C38F", dark: "#1F9A6C", inner: "#E2F7EE", ribbon: "#1F9A6C" }, icon: <CheckerFlag /> },
  "king-steady": { shape: "hexagon", pal: { main: "#4FB3E8", dark: "#2B7BC8", inner: "#E3F3FC", ribbon: "#2B7BC8" }, icon: <Chevrons color="#2B7BC8" /> },
  "king-drive": { shape: "sunburst", pal: { main: "#F47A38", dark: "#C2501C", inner: "#FFE8D6", ribbon: "#C2501C" }, icon: <><Bolt x={-8} small /><Bolt x={8} small /></> },
  "king-crazy": { shape: "star", pal: { main: "#E5484D", dark: "#B0282D", inner: "#FFE3E3", ribbon: "#B0282D" }, icon: <Rocket /> },
  "king-pure": { shape: "shield", pal: { main: "#19A7A0", dark: "#0E7B76", inner: "#DDF6F3", ribbon: "#0E7B76" }, icon: <Flame outer="#19A7A0" core="#8FE3D9" /> },
  "king-peak": { shape: "laurel", pal: { main: "#F2B705", dark: "#C98F00", inner: "#FFF3B8", ribbon: "#EE6A2A" }, icon: <Peak /> },
};

export function BadgeArtSvg({ art, earned, className }: { art: BadgeArt; earned: boolean; className?: string }) {
  const a = ART[art];
  const pal = earned ? a.pal : LOCK;
  return (
    <svg viewBox="0 0 100 110" className={className ?? "size-20"} aria-hidden>
      {/* 緞帶 */}
      <path d="M33 66 25 104l9-6 7 8 6-36z" fill={pal.ribbon} />
      <path d="M67 66l8 38-9-6-7 8-6-36z" fill={pal.ribbon} />
      {a.shape === "laurel" && earned && <Laurel />}
      <ShapeEl shape={a.shape} fill={pal.main} stroke={pal.dark} scale={1} />
      <ShapeEl shape={a.shape} fill={pal.inner} scale={0.76} />
      {earned ? a.icon : <Lock />}
      {earned && <Sparkle x={80} y={14} />}
      {earned && (a.shape === "laurel" || a.shape === "star") && <Sparkle x={16} y={22} small />}
    </svg>
  );
}

function ShapeEl({ shape, fill, stroke, scale }: { shape: Shape; fill: string; stroke?: string; scale: number }) {
  const t = scale === 1 ? undefined : `translate(${C.x} ${C.y}) scale(${scale}) translate(${-C.x} ${-C.y})`;
  const p = { fill, stroke, strokeWidth: stroke ? 3 : 0, strokeLinejoin: "round" as const, transform: t };
  switch (shape) {
    case "circle":
    case "laurel":
      return <circle cx={C.x} cy={C.y} r={37} {...p} />;
    case "hexagon":
      return <polygon points="50,7 84,26.5 84,65.5 50,85 16,65.5 16,26.5" {...p} />;
    case "shield":
      return <path d="M50 8c10 5 21 7 33 6 1 30-9 57-33 70C26 71 16 44 17 14c12 1 23-1 33-6z" {...p} />;
    case "rounded":
      return <rect x={14} y={10} width={72} height={72} rx={18} {...p} />;
    case "sunburst":
      return <polygon points={starPoints(16, 39, 32)} {...p} />;
    case "star":
      return <polygon points={starPoints(5, 42, 26, -90)} {...p} strokeWidth={stroke ? 3 : 0} />;
  }
}

function starPoints(n: number, outer: number, inner: number, start = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = ((start + (i * 180) / n) * Math.PI) / 180;
    pts.push(`${(C.x + r * Math.cos(a)).toFixed(1)},${(C.y + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(" ");
}

function Sparkle({ x, y, small }: { x: number; y: number; small?: boolean }) {
  const s = small ? 0.6 : 1;
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-9C1-3 3-1 9 0 3 1 1 3 0 9-1 3-3 1-9 0-3-1-1-3 0-9z" fill="#FFC21A" />;
}

function Laurel() {
  const leaf = (x: number, y: number, r: number) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={4} ry={9} transform={`rotate(${r} ${x} ${y})`} fill="#2FA05A" />;
  return (
    <g>
      {leaf(12, 36, -15)}
      {leaf(10, 52, 10)}
      {leaf(18, 66, 40)}
      {leaf(88, 36, 15)}
      {leaf(90, 52, -10)}
      {leaf(82, 66, -40)}
    </g>
  );
}

function Lock() {
  return (
    <g>
      <path d="M42 46v-7a8 8 0 0 1 16 0v7" fill="none" stroke="#A39B8E" strokeWidth={4.5} />
      <rect x={37} y={44} width={26} height={19} rx={4} fill="#A39B8E" />
    </g>
  );
}

// 側面的外送機車＋外送箱（2026/11/25 使用者要求畫清楚）
function Scooter() {
  return (
    <g transform="translate(4 -2)">
      <path d="M21 47h7M19 52h8M21 57h6" stroke="#F49A6A" strokeWidth={2.4} strokeLinecap="round" />
      <rect x={31} y={28} width={16} height={14} rx={2.5} fill="#FFC21A" stroke="#D99A00" strokeWidth={2} />
      <path d="M33 33h12" stroke="#D99A00" strokeWidth={1.8} />
      <path d="M29 60c0-7 4.5-11 11-11h9c2.2 0 3.4 1 4 3l1.2 3.5h6L57 40l4.2-1 4.2 17.6c1.8.7 2.9 2.4 2.9 4.4v1H29z" fill="#EE6A2A" />
      <rect x={34} y={44} width={15} height={4.6} rx={2.3} fill={BROWN} />
      <path d="M58 39.5l7.5-2" stroke={BROWN} strokeWidth={3} strokeLinecap="round" />
      <circle cx={64} cy={45} r={2.6} fill="#FFE9A8" stroke="#D99A00" strokeWidth={1.2} />
      <circle cx={36} cy={62} r={6.6} fill={BROWN} />
      <circle cx={36} cy={62} r={2.6} fill="#F4EDE4" />
      <circle cx={63} cy={62} r={6.6} fill={BROWN} />
      <circle cx={63} cy={62} r={2.6} fill="#F4EDE4" />
    </g>
  );
}

function Bolt({ x, small }: { x: number; small?: boolean }) {
  const s = small ? 0.72 : 1;
  return <path transform={`translate(${50 + x} 46) scale(${s}) translate(-50 -46)`} d="M55 22 38 50h11l-5 21 19-30H52z" fill="#EE6A2A" stroke="#C2501C" strokeWidth={2} strokeLinejoin="round" />;
}

function Gift() {
  return (
    <g>
      <rect x={36} y={43} width={28} height={20} rx={2.5} fill="#EE6A2A" />
      <rect x={34} y={36} width={32} height={9} rx={2.5} fill="#F47A38" />
      <rect x={47} y={36} width={6} height={27} fill="#FFC21A" />
      <path d="M50 36c-4-6-12-7-12-2s7 3 12 2zM50 36c4-6 12-7 12-2s-7 3-12 2z" fill="none" stroke="#FFC21A" strokeWidth={3} strokeLinejoin="round" />
    </g>
  );
}

function Flame({ outer, core }: { outer: string; core: string }) {
  return (
    <g>
      <path d="M50 21c4 10 15 14 15 29a15 15 0 0 1-30 0c0-8 5-12 6-19 3 3 4 6 4 9 2-7 5-11 5-19z" fill={outer} />
      <path d="M50 43c3 4 7 7 7 12a7 7 0 0 1-14 0c0-5 4-7 7-12z" fill={core} />
    </g>
  );
}

function Crown() {
  return (
    <g>
      <path d="M33 57 31 35l10.5 8.5L50 29l8.5 14.5L69 35l-2 22z" fill="#FFC21A" stroke="#D99A00" strokeWidth={2.5} strokeLinejoin="round" />
      <rect x={33} y={55} width={34} height={6} rx={3} fill="#EE6A2A" />
      <circle cx={31} cy={34} r={3} fill="#E5484D" />
      <circle cx={50} cy={28} r={3} fill="#E5484D" />
      <circle cx={69} cy={34} r={3} fill="#E5484D" />
    </g>
  );
}

function Clock() {
  return (
    <g>
      <circle cx={50} cy={42} r={16} fill="#fff" stroke={BROWN} strokeWidth={3.5} />
      <path d="M50 42V31M50 42l7.5 4.5" stroke="#EE6A2A" strokeWidth={3.5} strokeLinecap="round" />
      <text x={50} y={72} textAnchor="middle" fontSize={13} fontWeight={900} fill="#2B7BC8" fontFamily="system-ui, sans-serif">
        8h
      </text>
    </g>
  );
}

function Calendar() {
  return (
    <g>
      <rect x={31} y={28} width={38} height={36} rx={5} fill="#fff" stroke={BROWN} strokeWidth={3} />
      <path d="M31 33a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v5H31z" fill="#EE6A2A" />
      <text x={50} y={58} textAnchor="middle" fontSize={15} fontWeight={900} fill="#263746" fontFamily="system-ui, sans-serif">
        40h
      </text>
    </g>
  );
}

function CheckerFlag() {
  const cells: ReactNode[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) cells.push(<rect key={`${r}-${c}`} x={39 + c * 6} y={27 + r * 6} width={6} height={6} fill={BROWN} />);
  return (
    <g>
      <rect x={35.5} y={25} width={3.5} height={42} rx={1.7} fill={BROWN} />
      <rect x={39} y={27} width={24} height={18} fill="#fff" stroke={BROWN} strokeWidth={1.5} />
      {cells}
      <ellipse cx={37} cy={67} rx={9} ry={2.5} fill="#1F9A6C" opacity={0.35} />
    </g>
  );
}

function Chevrons({ color }: { color: string }) {
  return <path d="M34 60l16-13 16 13M34 44l16-13 16 13" fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />;
}

function Rocket() {
  return (
    <g>
      <path d="M43 52l-8 9h9zM57 52l8 9h-9z" fill="#EE6A2A" />
      <path d="M50 22c8 6 10 17 8.5 32h-17C40 39 42 28 50 22z" fill="#fff" stroke="#B0282D" strokeWidth={2.5} strokeLinejoin="round" />
      <circle cx={50} cy={38} r={4.5} fill="#4FB3E8" stroke="#B0282D" strokeWidth={2} />
      <path d="M45 56h10l-5 11z" fill="#FFC21A" />
    </g>
  );
}

function Peak() {
  return (
    <g>
      <path d="M27 64l17-28 8 12 6-8 15 24z" fill="#C98F5A" stroke="#8A5A33" strokeWidth={2} strokeLinejoin="round" />
      <path d="M44 36l-5.5 9 5-2 4 3z" fill="#fff" />
      <path d="M44 36V23" stroke={BROWN} strokeWidth={2.5} strokeLinecap="round" />
      <path d="M44 23l11 3.5-11 3.5z" fill="#EE6A2A" />
    </g>
  );
}
