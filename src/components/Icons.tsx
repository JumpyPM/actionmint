// Small line icons (24×24, drawn with the current text colour).
import type { ReactNode, SVGProps } from "react";

const Svg = ({ children, ...p }: SVGProps<SVGSVGElement> & { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
    {children}
  </svg>
);

export const Icon = {
  chat: () => (
    <Svg>
      <path d="M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
      <path d="M19 9h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-4-3h-3" />
    </Svg>
  ),
  question: () => (
    <Svg>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.3 9a2.8 2.8 0 0 1 5.4 1c0 2-2.7 2.5-2.7 4.2" />
      <circle cx="12" cy="17.6" r="0.4" fill="currentColor" />
    </Svg>
  ),
  log: () => (
    <Svg>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </Svg>
  ),
  path: () => (
    <Svg>
      <circle cx="5" cy="6" r="2.2" />
      <circle cx="12" cy="12" r="2.2" />
      <circle cx="19" cy="18" r="2.2" />
      <circle cx="19" cy="6" r="2.2" />
      <path d="M6.7 7.5l3.6 3M13.7 13.5l3.6 3M14 11l3.2-3.4" />
    </Svg>
  ),
  send: () => (
    <Svg>
      <path d="M21 3L10 14" />
      <path d="M21 3l-6.5 18-4.5-7-7-4.5L21 3z" />
    </Svg>
  ),
  report: () => (
    <Svg>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </Svg>
  ),
  calendar: () => (
    <Svg>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
      <path d="M8 14h3v3H8z" />
    </Svg>
  ),
  lock: () => (
    <Svg>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Svg>
  ),
  spark: () => (
    <Svg>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
      <path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7L19 16z" />
    </Svg>
  ),
  mail: () => (
    <Svg>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </Svg>
  ),
  user: () => (
    <Svg>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </Svg>
  ),
  code: () => (
    <Svg>
      <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
    </Svg>
  ),
  check: () => (
    <Svg>
      <path d="M4 12.5l5 5L20 6.5" />
    </Svg>
  ),
  play: () => (
    <Svg>
      <path d="M7 4.5v15l12-7.5-12-7.5z" fill="currentColor" stroke="none" />
    </Svg>
  ),
  fish: () => (
    <Svg>
      <path d="M3 12c3-5 10-6 14-2l4-3v10l-4-3c-4 4-11 3-14-2z" />
      <circle cx="8" cy="11" r="0.6" fill="currentColor" />
    </Svg>
  ),
  money: () => (
    <Svg>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M15 8.5c-.6-1-1.8-1.5-3-1.5-1.7 0-3 .9-3 2.3 0 3.2 6 1.7 6 5 0 1.4-1.3 2.4-3 2.4-1.3 0-2.6-.6-3.2-1.6M12 5v2M12 17v2" />
    </Svg>
  ),
  board: () => (
    <Svg>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="10" rx="1.5" />
      <rect x="17" y="4" width="4" height="13" rx="1.5" />
    </Svg>
  ),
  doc: () => (
    <Svg>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </Svg>
  ),
  layers: () => (
    <Svg>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M3 13l9 5 9-5" />
    </Svg>
  ),
};
