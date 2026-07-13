// ════════════════════════════════════════════════════════════════
//  BRANDING CONFIG  —  yahan sab kuch change karo
//  Server restart ke baad changes reflect honge.
// ════════════════════════════════════════════════════════════════

const branding = {

  // ── App Identity ─────────────────────────────────────────────
  // Sidebar, login card, browser tab mein dikhega
  appName: 'APDS-BMS',

  // Logo: public/ folder mein file rakho, phir path do
  //   '/aplus.png'  →  public/aplus.png    ← RECOMMENDED
  //   null          →  initials badge dikhega
  logoPath: '/aplus.png' as string | null,

  // Browser tab icon (favicon): public/ folder mein file rakho
  //   '/favicon.png'  →  public/favicon.png
  //   null            →  default favicon
  faviconPath: '/Apluslogo.jpeg' as string | null,

  // ── Header ───────────────────────────────────────────────────
  // Search box placeholder text
  searchPlaceholder: 'Search firms, documents, tags...',

  // ── Login Page ───────────────────────────────────────────────
  // Headline ke upar chhoti line
  loginBadge: 'Bid & Document Management Portal',

  // Main headline — 3 parts mein:
  //   "[loginHeadlinePre] [loginHeadlineAccent] [loginHeadlinePost]"
  //   Accent word brand color mein dikhega
  loginHeadlinePre:    'One Platform for',
  loginHeadlineAccent: 'Bids,',
  loginHeadlinePost:   'Documents & Compliance.',

  // Feature list (left side, checkmarks ke saath)
  loginFeatures: [
    'AI-powered bid analysis from PDF',
    'Multi-firm document management',
    'GEM order tracking & templates',
    'Expiry alerts & notifications',
    'Role-based access control (RBAC)',
    'Audit trail for all actions',
  ],

  // Badge chips (feature ke neeche chhote labels)
  loginChips: [
    'AI ANALYSIS',
    'RBAC ENABLED',
    'SMART ALERTS',
    
  ],

  // ── Brand Colors ─────────────────────────────────────────────
  // Hex color — buttons, icons, highlights mein use hoga
  // Koi bhi hex color dal sakte ho:
  //   '#10b981'  →  green (emerald)
  //   '#2563eb'  →  blue
  //   '#7c3aed'  →  purple
  //   '#dc2626'  →  red
  accentColor: '#10b981',   // main color  (default: emerald)
  accentDark:  '#059669',   // hover color (thoda dark)
  accentLight: '#d1fae5',   // light bg

}

export default branding
