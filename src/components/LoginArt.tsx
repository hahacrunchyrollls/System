/**
 * CoreSync digital illustration for the sign-in panel.
 * Showroom, workshop benches, furniture panels and live operations cards —
 * drawn as a single inline SVG so it ships without an image asset.
 */
export function LoginArt({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 760 980"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
      role="presentation"
    >
      <defs>
        <linearGradient id="art-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0b1024" />
          <stop offset="0.55" stopColor="#171a45" />
          <stop offset="1" stopColor="#2b2a68" />
        </linearGradient>
        <radialGradient id="art-glow" cx="50%" cy="48%" r="58%">
          <stop offset="0" stopColor="#f59e0b" stopOpacity="0.22" />
          <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="art-amber" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
        <pattern id="art-grid" width="44" height="44" patternUnits="userSpaceOnUse">
          <path
            d="M44 0H0V44"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.05"
            strokeWidth="1"
          />
        </pattern>
      </defs>

      <rect width="760" height="980" fill="url(#art-bg)" />
      <rect width="760" height="980" fill="url(#art-grid)" />
      <ellipse cx="380" cy="470" rx="380" ry="360" fill="url(#art-glow)" className="art-glow" />

      {/* ---------------------------------------------------------- doodles */}
      <g fill="none" stroke="#f3ead9" strokeOpacity="0.28" strokeWidth="2">
        <path d="M104 86h96a10 10 0 0 1 10 10v34a10 10 0 0 1-10 10h-52l-14 14v-14h-30a10 10 0 0 1-10-10V96a10 10 0 0 1 10-10Z" />
        <circle cx="130" cy="113" r="2.4" fill="#f3ead9" stroke="none" />
        <circle cx="146" cy="113" r="2.4" fill="#f3ead9" stroke="none" />
        <circle cx="162" cy="113" r="2.4" fill="#f3ead9" stroke="none" />
        <path d="M636 68a26 26 0 1 1 0 52 26 26 0 0 1 0-52Z" />
        <path d="M626 94h20M636 84v20" strokeOpacity="0.2" />
        <path d="M398 88l30 22v30l-30 22-30-22v-30Z" />
        <path d="M368 110l30 22 30-22M398 160v-28" strokeOpacity="0.18" />
        <path d="M206 128c10-14 34-14 44 0M206 128h44l-6 9h-32Z" />
        <path
          d="M536 128c-8 8-6 20 3 25l14 8M549 152l16-16M556 136l10 10"
          strokeLinecap="round"
        />
        <circle cx="168" cy="214" r="22" />
        <path d="M146 214h44M168 192c10 12 10 32 0 44M168 192c-10 12-10 32 0 44" strokeOpacity="0.18" />
        <path d="M612 210h44a6 6 0 0 1 6 6v34a6 6 0 0 1-6 6h-44a6 6 0 0 1-6-6v-34a6 6 0 0 1 6-6Z" />
        <path d="m606 216 31 22 31-22" strokeOpacity="0.2" />
        <path d="M694 150v18M685 159h18M120 318v16M112 326h16M472 62v14M465 69h14" strokeOpacity="0.3" />
        <path d="M640 470c18-10 36 0 36 18s-18 26-30 18-10-28-6-36Z" strokeOpacity="0.2" />
      </g>

      {/* ---------------------------------------------------- furniture rack */}
      <g>
        <rect x="588" y="468" width="114" height="224" fill="#16223c" stroke="#3e537d" strokeWidth="2" />
        <path d="M588 528h114M588 588h114M588 648h114" stroke="#3e537d" strokeWidth="2" />
        <rect x="602" y="500" width="34" height="28" rx="3" fill="#2b3d63" />
        <rect x="650" y="496" width="36" height="32" rx="3" fill="#2c3f66" />
        <rect x="602" y="560" width="84" height="28" rx="3" fill="#22345a" />
        <rect x="602" y="620" width="40" height="28" rx="3" fill="#2b3d63" />
        <rect x="652" y="620" width="34" height="28" rx="3" fill="#2c3f66" />
        <circle cx="596" cy="696" r="5" fill="#0b1324" stroke="#445a86" strokeWidth="2" />
        <circle cx="694" cy="696" r="5" fill="#0b1324" stroke="#445a86" strokeWidth="2" />
      </g>

      {/* --------------------------------------------------------- warehouse */}
      <g>
        <rect x="176" y="430" width="320" height="256" fill="#16223c" stroke="#3e537d" strokeWidth="2" />
        <path d="M150 430 336 344l186 86Z" fill="#1d2d4e" stroke="#3e537d" strokeWidth="2" />
        <path d="M150 430h372" stroke="#f59e0b" strokeOpacity="0.5" strokeWidth="2" />
        <path d="M204 430v-26M256 430v-44M308 430v-58M360 430v-66M412 430v-58M464 430v-44" stroke="#2c3f66" strokeWidth="2" />
        <rect x="196" y="454" width="138" height="30" rx="6" fill="url(#art-amber)" />
        <text
          x="265"
          y="474"
          textAnchor="middle"
          fontSize="12"
          fontWeight="800"
          letterSpacing="1.4"
          fill="#121a2e"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          CORESYNC
        </text>
        <rect x="300" y="540" width="94" height="146" fill="#0b1324" stroke="#3e537d" strokeWidth="2" />
        <path d="M300 566h94" stroke="#f59e0b" strokeOpacity="0.55" strokeWidth="2" />
        <path d="M347 540v146" stroke="#233755" strokeWidth="2" />
        <rect x="214" y="560" width="50" height="34" fill="#0f1a30" stroke="#33466e" strokeWidth="2" />
        <rect x="214" y="612" width="50" height="34" fill="#0f1a30" stroke="#33466e" strokeWidth="2" />
        <path d="M224 686h130" stroke="#2c3f66" strokeWidth="2" />
      </g>

      {/* ------------------------------------------------------ chart card */}
      <g className="art-float">
        <rect x="62" y="272" width="186" height="136" rx="14" fill="#141d38" stroke="#ffffff" strokeOpacity="0.1" />
        <text
          x="84"
          y="300"
          fontSize="10"
          fontWeight="700"
          letterSpacing="1.6"
          fill="#c7d2e5"
          opacity="0.75"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          STOCK LEVELS
        </text>
        <path d="M84 384h142" stroke="#ffffff" strokeOpacity="0.18" />
        <rect x="90" y="342" width="18" height="42" rx="3" fill="url(#art-amber)" />
        <rect x="122" y="320" width="18" height="64" rx="3" fill="#f59e0b" opacity="0.85" />
        <rect x="154" y="332" width="18" height="52" rx="3" fill="#f59e0b" opacity="0.6" />
        <rect x="186" y="306" width="18" height="78" rx="3" fill="#fbbf24" />
        <path d="M84 314h30" stroke="#ffffff" strokeOpacity="0.14" />
      </g>

      {/* ------------------------------------------------------------ gauge */}
      <g className="art-float" style={{ animationDelay: "0.35s" }}>
        <circle cx="596" cy="340" r="56" fill="#141d38" stroke="#2c3f66" strokeWidth="12" />
        <circle
          className="art-gauge"
          cx="596"
          cy="340"
          r="56"
          fill="none"
          stroke="url(#art-amber)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray="238 352"
          transform="rotate(-90 596 340)"
        />
        <text
          x="596"
          y="338"
          textAnchor="middle"
          fontSize="26"
          fontWeight="800"
          fill="#f6efdf"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          94%
        </text>
        <text
          x="596"
          y="360"
          textAnchor="middle"
          fontSize="9"
          letterSpacing="1.4"
          fill="#c7d2e5"
          opacity="0.7"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          AVAILABILITY
        </text>
      </g>

      {/* ------------------------------------------------------- checklist */}
      <g className="art-float" style={{ animationDelay: "0.7s" }}>
        <rect x="58" y="500" width="178" height="138" rx="14" fill="#141d38" stroke="#ffffff" strokeOpacity="0.1" />
        <text
          x="80"
          y="528"
          fontSize="10"
          fontWeight="700"
          letterSpacing="1.6"
          fill="#c7d2e5"
          opacity="0.75"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          RECEIVING CHECK
        </text>
        <g stroke="#f59e0b" strokeWidth="2" fill="none">
          <circle cx="92" cy="552" r="7" />
          <path d="m88 552 3 3 5-6" />
          <circle cx="92" cy="582" r="7" />
          <path d="m88 582 3 3 5-6" />
          <circle cx="92" cy="612" r="7" stroke="#7f93bb" />
        </g>
        <path d="M110 552h100M110 582h100M110 612h74" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* ------------------------------------------------------ delivery van */}
      <g>
        <rect x="46" y="716" width="98" height="54" fill="#1c2c4c" stroke="#445a86" strokeWidth="2" />
        <path d="M46 732h98" stroke="#f59e0b" strokeOpacity="0.6" strokeWidth="2" />
        <path d="M144 736h34l18 20v14h-52Z" fill="#22345a" stroke="#445a86" strokeWidth="2" />
        <path d="M152 744h22l10 12h-32Z" fill="#0f1a30" />
        <circle cx="76" cy="776" r="12" fill="#0b1324" stroke="#4b5f88" strokeWidth="3" />
        <circle cx="170" cy="776" r="12" fill="#0b1324" stroke="#4b5f88" strokeWidth="3" />
      </g>

      {/* -------------------------------------------------------- workbench */}
      <g>
        <rect x="268" y="656" width="120" height="14" rx="4" fill="url(#art-amber)" />
        <rect x="280" y="670" width="10" height="46" fill="#2b3d63" />
        <rect x="366" y="670" width="10" height="46" fill="#2b3d63" />
        <rect x="300" y="614" width="56" height="42" rx="5" fill="#16233f" stroke="#0b1324" strokeWidth="2" />
        <path d="M306 620h44v22h-44Z" fill="#2c3f66" />
        <rect x="404" y="620" width="10" height="36" fill="#c7d2e5" />
        <rect x="414" y="648" width="34" height="8" rx="3" fill="#f59e0b" opacity="0.75" />
        <path d="M250 660h-12v56h12" fill="none" stroke="#445a86" strokeWidth="3" strokeLinecap="round" />
      </g>

      {/* -------------------------------------------------------- table saw */}
      <g>
        <rect x="548" y="700" width="132" height="18" rx="4" fill="#0b1324" stroke="#445a86" strokeWidth="2" />
        <rect x="566" y="664" width="96" height="36" rx="4" fill="#22345a" stroke="#445a86" strokeWidth="2" />
        <circle cx="614" cy="682" r="13" fill="none" stroke="url(#art-amber)" strokeWidth="5" />
        <circle cx="614" cy="682" r="3" fill="#f59e0b" />
        <path d="M566 656h96" stroke="#c7d2e5" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round" />
        <path d="M600 700v18M628 700v18" stroke="#445a86" strokeWidth="3" />
        <rect x="656" y="640" width="14" height="24" rx="3" fill="#f59e0b" opacity="0.7" />
      </g>

      {/* ------------------------------------------------------- furniture panels */}
      <g>
        <rect x="470" y="612" width="62" height="62" fill="#1c2c4c" stroke="#48608e" strokeWidth="2" />
        <path d="m470 612 62 62M532 612l-62 62" stroke="#ffffff" strokeOpacity="0.12" />
        <rect x="482" y="552" width="50" height="50" fill="#22345a" stroke="#48608e" strokeWidth="2" />
        <path d="M482 552v50" stroke="#f59e0b" strokeOpacity="0.55" strokeWidth="3" />
      </g>

      {/* ------------------------------------------------------- connectors */}
      <g stroke="#f59e0b" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="6 8" fill="none">
        <path d="M250 340c60 30 90 50 110 88" />
        <path d="M548 372c0 60-40 90-80 120" />
        <path d="M236 570h32" />
      </g>

      {/* ----------------------------------------------------------- ground */}
      <rect x="0" y="790" width="760" height="60" fill="#0a1220" />
      <path d="M20 818h720" stroke="#f59e0b" strokeOpacity="0.28" strokeWidth="3" strokeDasharray="26 20" />
      <path d="M0 870h760" stroke="#ffffff" strokeOpacity="0.04" strokeWidth="2" />
      <path d="M0 910h760" stroke="#ffffff" strokeOpacity="0.03" strokeWidth="2" />
    </svg>
  );
}
