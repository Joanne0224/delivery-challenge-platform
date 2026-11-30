// Q 版彩色小圖示（2026/11/23 改版）：全部用 SVG 畫，不載入圖片、不吃流量；除了問號小騎士，圖示都沒有臉
type P = { className?: string };
const Svg = ({ className, children }: P & { children: React.ReactNode }) => (
  <svg viewBox="0 0 48 48" className={className ?? "size-10"} aria-hidden>
    {children}
  </svg>
);

// 外送王小標誌（頁首左上角）：Q 版外送機車＋小皇冠，橘黃配色
export const QLogo = ({ className }: P) => (
  <Svg className={className}>
    <circle cx="24" cy="24" r="23" fill="#FFF7E6" />
    <path d="M16.500 15.500 15 7.500l5.200 3.800L24 5l3.800 6.300L33 7.500l-1.500 8z" fill="#FFC21A" stroke="#D99A00" strokeWidth="1.500" strokeLinejoin="round" />
    <rect x="9.500" y="19.500" width="9.500" height="8.500" rx="2" fill="#FFC21A" stroke="#D99A00" strokeWidth="1.500" />
    <path d="M9.500 36c0-4.600 3.200-7.600 8-7.600h6.500c1.700 0 2.700.9 3.200 2.400l.7 2h4.100l-2.200-9.300 2.900-.7 2.700 11.400c1.200.5 2 1.700 2 3.100V38H9.500z" fill="#EE6A2A" />
    <rect x="16.500" y="25.800" width="9.500" height="3.200" rx="1.600" fill="#C2501C" />
    <path d="M30.500 21.800l5.500-1.500" stroke="#C2501C" strokeWidth="2.800" strokeLinecap="round" />
    <circle cx="15" cy="37.500" r="4.300" fill="#C2501C" />
    <circle cx="15" cy="37.500" r="1.700" fill="#FFF7E6" />
    <circle cx="35" cy="37.500" r="4.300" fill="#C2501C" />
    <circle cx="35" cy="37.500" r="1.700" fill="#FFF7E6" />
  </Svg>
);

// 📢 圓胖喇叭
export const QMegaphone = ({ className }: P) => (
  <Svg className={className}>
    <path d="M9 19c0-2 1.5-3.5 3.5-3.5H18L33 7.5c2-1 4 .3 4 2.5v26c0 2.2-2 3.5-4 2.5l-15-8h-5.500C10.500 30.500 9 29 9 27z" fill="#FFC21A" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M18 15.500v15" stroke="#D99A00" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M15 31l2.500 8.500c.4 1.300 1.700 2 3 1.600 1.300-.4 2-1.700 1.600-3L20.500 32z" fill="#fff" />
    <path d="M41 18c1.800 3.200 1.800 6.800 0 10" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </Svg>
);

export const QFlag = ({ className }: P) => (
  <Svg className={className}>
    <rect x="10" y="6" width="4" height="37" rx="2" fill="#263746" />
    <path d="M14 8c8-3 12 3 24 0v19c-12 3-16-3-24 0z" fill="#EE6A2A" />
    <path d="M14 8c4-1.500 7-.8 10 .4v9.600c-3-1.200-6-1.900-10-.4z" fill="#FFC21A" />
    <ellipse cx="12" cy="43" rx="8" ry="2.500" fill="#D99A00" />
  </Svg>
);

export const QTrophy = ({ className }: P) => (
  <Svg className={className}>
    <path d="M13 11H6c0 9 3.500 13 10 14M35 11h7c0 9-3.500 13-10 14" fill="none" stroke="#D99A00" strokeWidth="3.500" strokeLinecap="round" />
    <path d="M13 6h22v13c0 7-5 12-11 12s-11-5-11-12z" fill="#FFC21A" />
    <path d="M18 9v10c0 3 1 5 3 7" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="3" strokeLinecap="round" />
    <rect x="21" y="30" width="6" height="7" fill="#D99A00" />
    <rect x="14" y="36" width="20" height="7" rx="2.500" fill="#EE6A2A" />
  </Svg>
);

export const QBook = ({ className }: P) => (
  <Svg className={className}>
    <rect x="8" y="5" width="32" height="38" rx="6" fill="#3F8FDB" />
    <rect x="8" y="5" width="8" height="38" rx="4" fill="#256DB3" />
    <rect x="20" y="13" width="15" height="4" rx="2" fill="#fff" />
    <rect x="20" y="21" width="15" height="4" rx="2" fill="#D6E6F7" />
    <path d="M22 43v-9l4 3 4-3v9z" fill="#FFC21A" />
  </Svg>
);

export const QGear = ({ className }: P) => (
  <Svg className={className}>
    <path d="M20 5h8l1.300 5.300 3.700 1.500 4.700-2.800 5.600 5.600-2.800 4.700 1.500 3.700L47 28l-.1 0-5.200 1.300-1.500 3.700 2.800 4.700-5.600 5.600-4.700-2.800-3.700 1.500L28 47h-8l-1.300-5.300-3.700-1.500-4.700 2.800-5.600-5.600 2.800-4.700-1.500-3.700L1 28v-8l5.300-1.300 1.500-3.700L5 10.300l5.600-5.600 4.700 2.800L19 6z" fill="#7C8FA3" transform="translate(2.400 2.400) scale(.9)" />
    <circle cx="24" cy="24" r="9" fill="#FFC21A" />
    <circle cx="24" cy="24" r="4" fill="#fff" />
  </Svg>
);

export const QPeople = ({ className }: P) => (
  <Svg className={className}>
    <circle cx="33" cy="17" r="7" fill="#FFC21A" />
    <path d="M21 41c0-9 5-14 12-14s12 5 12 14z" fill="#F4B92E" />
    <circle cx="18" cy="16" r="9" fill="#EE6A2A" />
    <path d="M3 43c0-11 6-17 15-17s15 6 15 17z" fill="#C2501C" />
  </Svg>
);

export const QChart = ({ className }: P) => (
  <Svg className={className}>
    <rect x="5" y="5" width="38" height="38" rx="8" fill="#DDEFD9" />
    <rect x="11" y="25" width="7" height="12" rx="2" fill="#3FAE6B" />
    <rect x="21" y="17" width="7" height="20" rx="2" fill="#EE6A2A" />
    <rect x="31" y="11" width="7" height="26" rx="2" fill="#3F8FDB" />
  </Svg>
);

export const QTools = ({ className }: P) => (
  <Svg className={className}>
    <path d="M30 6a11 11 0 0 0-10 15L6.500 34.500a4.900 4.900 0 0 0 7 7L27 28a11 11 0 0 0 14.500-13L34 22l-7-1-1-7 7.500-7.500A11 11 0 0 0 30 6z" fill="#7C8FA3" />
    <circle cx="10" cy="38" r="2" fill="#fff" />
    <circle cx="38" cy="38" r="6" fill="#EE6A2A" />
  </Svg>
);

export const QAlert = ({ className }: P) => (
  <Svg className={className}>
    <path d="M20.500 7.500c1.600-2.700 5.400-2.700 7 0l16 27.500c1.600 2.700-.4 6-3.500 6H8c-3.100 0-5.100-3.300-3.500-6z" fill="#FFC21A" stroke="#D99A00" strokeWidth="2" strokeLinejoin="round" />
    <rect x="21.500" y="15" width="5" height="14" rx="2.500" fill="#C2501C" />
    <circle cx="24" cy="34" r="3" fill="#C2501C" />
  </Svg>
);

export const QEye = ({ className }: P) => (
  <Svg className={className}>
    <path d="M3 24C8 14 15 9 24 9s16 5 21 15c-5 10-12 15-21 15S8 34 3 24z" fill="#D6E6F7" stroke="#3F8FDB" strokeWidth="3" strokeLinejoin="round" />
    <circle cx="24" cy="24" r="9" fill="#3F8FDB" />
    <circle cx="24" cy="24" r="4" fill="#263746" />
    <circle cx="27" cy="21" r="2" fill="#fff" />
  </Svg>
);

// 回報面板的五個時段
export const SLOT_QICONS: Record<string, (p: P) => React.ReactNode> = {
  早餐: ({ className }) => (
    <Svg className={className}>
      <circle cx="24" cy="29" r="11" fill="#FFC21A" />
      <path d="M24 8v6M9 16l4 4M39 16l-4 4" stroke="#EE6A2A" strokeWidth="3.500" strokeLinecap="round" />
      <rect x="4" y="29" width="40" height="13" rx="4" fill="#F3B98F" />
    </Svg>
  ),
  午餐: ({ className }) => (
    <Svg className={className}>
      <path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.500 10.500l3.500 3.500M34 34l3.500 3.500M37.500 10.500L34 14M14 34l-3.500 3.500" stroke="#EE6A2A" strokeWidth="3.500" strokeLinecap="round" />
      <circle cx="24" cy="24" r="11" fill="#FFC21A" />
    </Svg>
  ),
  晚餐: ({ className }) => (
    <Svg className={className}>
      <rect x="4" y="5" width="40" height="38" rx="9" fill="#FFE1CC" />
      <circle cx="24" cy="27" r="10" fill="#EE6A2A" />
      <rect x="4" y="29" width="40" height="14" rx="5" fill="#C2501C" />
    </Svg>
  ),
  宵夜: ({ className }) => (
    <Svg className={className}>
      <path d="M36 32A17 17 0 0 1 17 7a18 18 0 1 0 24 24 17 17 0 0 1-5 1z" fill="#3F6FB5" />
      <path d="M35 8l1.600 4.400L41 14l-4.400 1.600L35 20l-1.600-4.400L29 14l4.400-1.600z" fill="#FFC21A" />
    </Svg>
  ),
  其他時間: ({ className }) => (
    <Svg className={className}>
      <circle cx="24" cy="24" r="19" fill="#3FAE6B" />
      <circle cx="24" cy="24" r="14" fill="#fff" />
      <path d="M24 15v9l6 4" fill="none" stroke="#EE6A2A" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  ),
};
