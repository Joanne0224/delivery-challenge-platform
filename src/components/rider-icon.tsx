// 問號小騎士（2026/11/22，照 docs/問號小騎士-草稿.svg 重畫得精緻一點）
// 黃底圓鈕，裡面是戴橘色機車安全帽的小騎士：帽簷、耳罩、下巴扣帶、腮紅、微笑；右上角深藍小泡泡裝黃色「?」。
// 小動作（globals.css .rider-*）：偶爾眨眼、頭輕輕歪一下、泡泡上下飄；系統設定「減少動態效果」時全部停住。
// 「?」泡泡只有右下角浮動的教學按鈕才有（question）；主角區、慶祝卡等其他地方只有小騎士本人（2026/11/23）
export function RiderIcon({ className, still = false, question = false }: { className?: string; still?: boolean; question?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className={`${className ?? ""} ${still ? "" : "rider-live"}`} aria-hidden>
      <defs>
        <radialGradient id="rider-bg" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#FFE07A" />
          <stop offset="0.65" stopColor="#F4C542" />
          <stop offset="1" stopColor="#E9AE2B" />
        </radialGradient>
        <linearGradient id="rider-helmet" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF9A55" />
          <stop offset="1" stopColor="#F47A38" />
        </linearGradient>
        <clipPath id="rider-clip">
          <circle cx="50" cy="50" r="48" />
        </clipPath>
      </defs>

      {/* 黃底圓 */}
      <circle cx="50" cy="50" r="48" fill="url(#rider-bg)" />
      <circle cx="50" cy="50" r="46.5" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.5" />

      <g clipPath="url(#rider-clip)">
        {/* 肩膀（深藍外套＋橘色領口） */}
        <path d="M18 104 Q20 82 50 80 Q80 82 82 104 Z" fill="#263746" />
        <path d="M41 81 L50 90 L59 81 Q50 78 41 81 Z" fill="#F47A38" />

        <g className="rider-head">
          {/* 臉 */}
          <ellipse cx="50" cy="59" rx="20" ry="19" fill="#FFE3C4" />

          {/* 耳罩（安全帽兩側） */}
          <rect x="23" y="50" width="9" height="22" rx="4.5" fill="#E0642A" />
          <rect x="68" y="50" width="9" height="22" rx="4.5" fill="#E0642A" />
          <rect x="25" y="55" width="5" height="11" rx="2.5" fill="#F7915A" />
          <rect x="70" y="55" width="5" height="11" rx="2.5" fill="#F7915A" />

          {/* 下巴扣帶：從耳罩繞到下巴，扣環在右下 */}
          <path d="M28 71 Q34 84 50 84 Q66 84 72 71" fill="none" stroke="#263746" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="56.5" y="80.5" width="6" height="5" rx="1.5" fill="#F4C542" stroke="#263746" strokeWidth="1.2" />

          {/* 安全帽：圓頂＋白色賽車條紋＋亮光 */}
          <path d="M24 53 Q24 22 50 21 Q76 22 76 53 Z" fill="url(#rider-helmet)" />
          <path d="M45 21.4 Q50 21 55 21.4 L55 53 L45 53 Z" fill="#fff" fillOpacity="0.92" />
          <path d="M32 33 Q37 26 45 24.5" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />

          {/* 帽簷（深藍，往前多伸一點） */}
          <rect x="20" y="49.5" width="62" height="7.5" rx="3.75" fill="#263746" />
          <rect x="24" y="50.6" width="30" height="2" rx="1" fill="#fff" fillOpacity="0.25" />

          {/* 眼睛（會眨） */}
          <g className="rider-eyes">
            <ellipse cx="42.5" cy="63" rx="2.9" ry="3.3" fill="#263746" />
            <ellipse cx="57.5" cy="63" rx="2.9" ry="3.3" fill="#263746" />
            <circle cx="43.5" cy="61.8" r="1" fill="#fff" />
            <circle cx="58.5" cy="61.8" r="1" fill="#fff" />
          </g>

          {/* 腮紅 */}
          <ellipse cx="35.5" cy="69" rx="4.2" ry="2.5" fill="#F7A1A1" fillOpacity="0.9" />
          <ellipse cx="64.5" cy="69" rx="4.2" ry="2.5" fill="#F7A1A1" fillOpacity="0.9" />

          {/* 微笑 */}
          <path d="M44.5 70.5 Q50 76 55.5 70.5" fill="none" stroke="#263746" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </g>

      {/* 右上角：深藍小泡泡＋黃色「?」 */}
      {question && (
        <g className="rider-bubble">
          <path d="M70 26 L66 34 L75 29 Z" fill="#263746" />
          <circle cx="80" cy="19" r="15" fill="#263746" stroke="#fff" strokeWidth="2" />
          <text x="80" y="25.5" textAnchor="middle" fontSize="19" fontWeight="900" fill="#F4C542" fontFamily="Fredoka, system-ui, sans-serif">
            ?
          </text>
        </g>
      )}
    </svg>
  );
}
