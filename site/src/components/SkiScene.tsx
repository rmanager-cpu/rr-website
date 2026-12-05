import type { Mood } from '@/lib/skistay/widget';

// The picture on the Ski & Stay widget, one per mood (lib/skistay/widget.ts). The weather is never bad:
//   bluebird  a skier launching off a cliff into a blue sky, with an actual bluebird along for the ride
//   powder    a snowboarder waist-deep, throwing a plume, snow still falling
//   sunny     a big sun over fresh corduroy and a skier laying a turn
//   cruiser   a chairlift ride in soft light, a skier and a snowboarder side by side
// Drawn in SVG, decorative only (the words beside it say what the day is). Motion is in ski-widget.css and
// stops under prefers-reduced-motion.

const INK = '#1d2a33';
const SKIN = '#f2c9a0';

/** Far ridge and a white foreground, shared by the open-sky scenes. */
function Ridge({ far, near = '#ffffff' }: { far: string; near?: string }) {
  return (
    <>
      <path d="M0 292 L70 246 L132 276 L226 214 L318 280 L410 228 L506 284 L640 232 L640 400 L0 400Z" fill={far} />
      <path d="M226 214 L252 232 L240 236 L226 228 L210 240 L204 229Z M410 228 L434 244 L420 248 L410 240 L396 250 L390 240Z M640 232 L640 252 L618 250 L606 245Z" fill="#fff" opacity="0.9" />
      <path d="M0 338 Q160 300 320 334 T640 318 L640 400 L0 400Z" fill={near} />
    </>
  );
}

function Pine({ x, y, s = 1, fill = '#1f4a3a' }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-3" y="-6" width="6" height="12" fill="#3b2c22" />
      <path d="M0 -78 L18 -46 L8 -46 L24 -22 L10 -22 L28 0 L-28 0 L-10 -22 L-24 -22 L-8 -46 L-18 -46Z" fill={fill} />
      <path d="M0 -78 L11 -58 L3 -61 L0 -55 L-4 -61 L-11 -58Z M-17 -32 L-9 -44 L9 -44 L17 -32 L6 -37 L0 -31 L-7 -37Z M-21 -8 L-11 -20 L11 -20 L21 -8 L8 -13 L0 -7 L-9 -13Z" fill="#fff" />
    </g>
  );
}

function Head({ x, y, lens }: { x: number; y: number; lens: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="11" fill={SKIN} />
      <path d="M-11 1 A11 11 0 0 1 11 -2 L11 -5 A11.5 11.5 0 0 0 -11.5 -3Z" fill={INK} />
      <path d="M-11.5 -2 A11.5 11.5 0 0 1 10 -7 L11.5 -1 L-11 1Z" fill={INK} />
      <rect x="0" y="-5" width="12.5" height="7.5" rx="3" fill={lens} stroke={INK} strokeWidth="1.5" />
    </g>
  );
}

/** A skier in the air: knees tucked, arms and poles thrown wide. Origin at the hips, facing right. */
function AirSkier() {
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d="M-22 -40 L-50 -66 M40 -44 L66 -72" stroke={INK} strokeWidth="2.5" />
      <path d="M-46 55 L54 45 Q66 43 70 34" stroke="#e08a2e" strokeWidth="6" />
      <path d="M8 -32 L-22 -40" stroke="#c93a26" strokeWidth="9" />
      <path d="M0 0 L26 10 L14 34" stroke="#14324e" strokeWidth="13" />
      <path d="M-52 47 L48 37 Q60 35 64 26" stroke="#f4ba68" strokeWidth="6" />
      <rect x="3" y="28" width="20" height="12" rx="4" fill={INK} transform="rotate(-6 13 34)" />
      <path d="M0 -2 L9 -32" stroke="#e2452f" strokeWidth="21" />
      <path d="M10 -32 L40 -44" stroke="#e2452f" strokeWidth="9" />
      <circle cx="-22" cy="-40" r="5.5" fill={INK} />
      <circle cx="40" cy="-44" r="5.5" fill={INK} />
      <Head x={15} y={-51} lens="#f4ba68" />
    </g>
  );
}

/** The bluebird itself. Origin at the body, flying right. */
function Bird() {
  return (
    <g>
      <path d="M-20 2 L-34 -4 L-30 6Z" fill="#1c55ad" />
      <ellipse cx="0" cy="2" rx="20" ry="11" fill="#2a6fd6" />
      <path d="M-6 8 Q4 16 16 6 Q8 2 -6 8Z" fill="#f08a3c" />
      <path className="skw-flap" d="M-10 -2 Q-6 -30 16 -26 Q8 -10 6 0Z" fill="#1c55ad" />
      <circle cx="13" cy="-2" r="2.2" fill="#fff" />
      <circle cx="13.6" cy="-2" r="1.1" fill={INK} />
      <path d="M19 0 L28 2 L19 5Z" fill="#f4ba68" />
    </g>
  );
}

function Bluebird() {
  return (
    <>
      <defs>
        <linearGradient id="skw-sky-bluebird" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b78d2" /><stop offset="1" stopColor="#9ad5ff" />
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#skw-sky-bluebird)" />
      <circle cx="548" cy="78" r="62" fill="#fff3b0" opacity="0.28" />
      <circle cx="548" cy="78" r="34" fill="#ffe27a" />
      <Ridge far="#cfe6f7" />
      <path d="M216 400 Q360 352 500 372 T640 362 L640 400Z" fill="#e3effa" />
      <Pine x={590} y={356} s={0.8} />
      <Pine x={624} y={376} s={1.05} />
      {/* the cliff, with its cap of fresh snow */}
      <path d="M0 150 L206 150 L232 176 L214 212 L230 262 L204 322 L216 400 L0 400Z" fill="#3b4a5c" />
      <path d="M150 168 L206 150 L232 176 L214 212 L190 200Z M120 260 L230 262 L204 322 L150 310Z M40 200 L100 190 L90 250 L30 260Z" fill="#51637a" />
      <path d="M0 400 L0 330 L60 300 L120 340 L216 400Z" fill="#2c3847" />
      <path d="M0 122 Q112 104 214 128 Q244 136 240 154 Q226 168 204 158 Q120 150 0 162Z" fill="#fff" />
      <path d="M0 162 Q120 150 204 158 Q226 168 240 154 Q238 172 214 174 Q120 160 0 172Z" fill="#cfe2f1" />
      {/* snow kicked off the lip */}
      <g fill="#fff">
        <circle cx="250" cy="138" r="13" opacity="0.95" /><circle cx="270" cy="126" r="9" opacity="0.9" />
        <circle cx="288" cy="134" r="6" opacity="0.85" /><circle cx="262" cy="150" r="7" opacity="0.8" />
        <circle cx="304" cy="124" r="4" opacity="0.8" /><circle cx="318" cy="132" r="3" opacity="0.7" />
        <circle cx="284" cy="152" r="3.5" opacity="0.7" /><circle cx="300" cy="146" r="2.5" opacity="0.6" />
      </g>
      <g className="skw-float">
        <g transform="translate(396 176) rotate(-14) scale(1.5)"><AirSkier /></g>
      </g>
      <g className="skw-float skw-float--b" transform="translate(528 262) scale(1.05)"><Bird /></g>
    </>
  );
}

const FLAKES = [
  [24, 40, 2.6], [70, 150, 1.8], [118, 70, 3.2], [160, 210, 2], [205, 30, 2.4], [248, 120, 1.6], [286, 60, 3], [330, 20, 2],
  [372, 96, 2.6], [410, 40, 1.8], [452, 140, 3.2], [494, 64, 2.2], [536, 24, 2.8], [578, 110, 1.8], [616, 56, 2.6], [44, 228, 2.2],
  [140, 12, 1.6], [226, 190, 2.8], [308, 160, 1.8], [470, 208, 2.4], [560, 180, 3], [600, 232, 1.8], [96, 110, 2], [352, 200, 2.6],
];

function Powder() {
  return (
    <>
      <defs>
        <linearGradient id="skw-sky-powder" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f426b" /><stop offset="1" stopColor="#7aa7d1" />
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#skw-sky-powder)" />
      <path d="M0 246 L90 196 L170 236 L270 180 L370 240 L470 190 L560 238 L640 204 L640 400 L0 400Z" fill="#9dbfde" opacity="0.7" />
      <Pine x={66} y={270} s={1.5} fill="#173d31" />
      <Pine x={560} y={262} s={1.3} fill="#173d31" />
      <Pine x={612} y={282} s={1.7} fill="#1f4a3a" />
      <Pine x={14} y={292} s={1.2} fill="#1f4a3a" />
      <path d="M0 268 Q120 240 250 262 T470 254 T640 266 L640 400 L0 400Z" fill="#e6f1fa" />
      {/* the rooster tail */}
      <path d="M352 272 C322 186 246 108 138 100 C92 97 58 114 40 140 C98 134 150 158 186 202 C206 226 216 250 222 276Z" fill="#fff" />
      <path d="M352 272 C328 214 284 166 222 146 C262 184 284 230 290 274Z" fill="#d9e8f5" />
      <g fill="#fff">
        <circle cx="138" cy="98" r="17" /><circle cx="172" cy="96" r="12" /><circle cx="100" cy="104" r="13" /><circle cx="66" cy="118" r="11" />
        <circle cx="40" cy="140" r="9" /><circle cx="206" cy="108" r="9" /><circle cx="22" cy="164" r="6" /><circle cx="240" cy="126" r="7" />
        <circle cx="84" cy="78" r="6" /><circle cx="150" cy="70" r="5" /><circle cx="270" cy="150" r="5" /><circle cx="52" cy="92" r="4" />
      </g>
      {/* the rider, waist-deep */}
      <g transform="translate(392 262) scale(1.65)" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M26 4 L70 -14 Q82 -18 84 -8" stroke="#e2452f" strokeWidth="9" />
        <path d="M-8 -34 L-42 -60" stroke="#d99a3f" strokeWidth="9" />
        <path d="M2 4 L-9 -34" stroke="#f4ba68" strokeWidth="23" />
        <path d="M-7 -33 L28 -28" stroke="#f4ba68" strokeWidth="9" />
        <circle cx="-42" cy="-60" r="5.5" fill={INK} />
        <circle cx="29" cy="-28" r="5.5" fill={INK} />
        <Head x={-10} y={-53} lens="#a5d9f4" />
      </g>
      <path d="M0 400 L0 290 Q150 266 330 280 Q362 258 410 262 Q470 250 520 274 Q590 266 640 284 L640 400Z" fill="#fff" />
      <path d="M0 400 L0 352 Q170 322 340 348 T640 336 L640 400Z" fill="#e3effa" />
      <g fill="#fff">
        <circle cx="470" cy="250" r="12" /><circle cx="496" cy="236" r="8" /><circle cx="520" cy="250" r="6" /><circle cx="452" cy="232" r="6" /><circle cx="512" cy="220" r="4" />
      </g>
      <g className="skw-fall" fill="#fff">
        {FLAKES.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} opacity={0.55 + (i % 4) * 0.12} />)}
      </g>
      <g className="skw-fall skw-fall--b" fill="#fff">
        {FLAKES.map(([x, y, r], i) => <circle key={i} cx={(x + 37) % 640} cy={y - 240} r={r * 0.8} opacity={0.5 + (i % 3) * 0.14} />)}
      </g>
    </>
  );
}

function Sunny() {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <>
      <defs>
        <linearGradient id="skw-sky-sunny" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f97ea" /><stop offset="1" stopColor="#d3edff" />
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#skw-sky-sunny)" />
      <circle cx="498" cy="104" r="96" fill="#fff3b0" opacity="0.3" />
      <g className="skw-spin" style={{ transformOrigin: '498px 104px' }} stroke="#ffd84d" strokeWidth="7" strokeLinecap="round">
        {rays.map((a) => <path key={a} d="M498 34 L498 12" transform={`rotate(${a} 498 104)`} />)}
      </g>
      <circle cx="498" cy="104" r="50" fill="#ffd84d" />
      <circle cx="498" cy="104" r="50" fill="#fff" opacity="0.18" />
      <path d="M0 268 L84 214 L150 250 L246 190 L330 250 L400 216 L470 262 L640 300 L640 400 L0 400Z" fill="#a9cdea" />
      <path d="M246 190 L272 207 L260 212 L246 204 L230 216 L224 204Z M84 214 L104 227 L94 231 L84 225 L72 233 L66 226Z M400 216 L420 229 L410 233 L400 227 L390 234 L384 226Z" fill="#fff" />
      {/* the groomed run, with its corduroy */}
      <path d="M0 262 L640 344 L640 400 L0 400Z" fill="#fff" />
      <g stroke="#d3e4f1" strokeWidth="2" fill="none">
        <path d="M0 276 L640 358" /><path d="M0 290 L640 372" /><path d="M0 304 L640 386" /><path d="M0 318 L640 400" />
        <path d="M0 332 L530 400" /><path d="M0 346 L420 400" /><path d="M0 360 L312 400" /><path d="M0 374 L204 400" /><path d="M0 388 L96 400" />
      </g>
      <Pine x={590} y={346} s={1.25} />
      <Pine x={630} y={372} s={0.9} />
      {/* the turn: a curved track and a fan of snow */}
      <path d="M40 262 Q150 262 200 300 Q230 322 286 318" stroke="#bcd6ea" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M262 324 C240 290 208 262 166 250 C150 244 136 250 132 262 C164 270 190 296 204 328Z" fill="#fff" stroke="#dcebf6" strokeWidth="1" />
      <g fill="#fff"><circle cx="150" cy="248" r="9" /><circle cx="170" cy="258" r="7" /><circle cx="134" cy="262" r="5" /><circle cx="186" cy="246" r="4" /></g>
      <g transform="translate(300 300) rotate(7) scale(1.25)" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M-8 -30 L-28 4 M42 -34 L52 8" stroke={INK} strokeWidth="2.5" />
        <path d="M-40 18 L52 18 Q62 17 66 9" stroke="#e08a2e" strokeWidth="6" />
        <path d="M2 -24 L-8 -30" stroke="#c93a26" strokeWidth="9" />
        <path d="M0 -22 L18 -8 L8 10" stroke="#14324e" strokeWidth="13" />
        <path d="M-46 12 L46 12 Q56 11 60 3" stroke="#f4ba68" strokeWidth="6" />
        <rect x="-2" y="2" width="20" height="12" rx="4" fill={INK} />
        <path d="M0 -24 L16 -52" stroke="#e2452f" strokeWidth="21" />
        <path d="M16 -50 L42 -34" stroke="#e2452f" strokeWidth="9" />
        <circle cx="-8" cy="-30" r="5.5" fill={INK} />
        <circle cx="42" cy="-34" r="5.5" fill={INK} />
        <Head x={23} y={-69} lens="#f4ba68" />
      </g>
    </>
  );
}

function Cruiser() {
  return (
    <>
      <defs>
        <linearGradient id="skw-sky-cruiser" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f93ba" /><stop offset="1" stopColor="#e9f1f7" />
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#skw-sky-cruiser)" />
      <circle cx="470" cy="112" r="92" fill="#fff6cf" opacity="0.5" />
      <circle cx="470" cy="112" r="44" fill="#ffe9a3" opacity="0.9" />
      <g fill="#fff">
        <g opacity="0.95"><ellipse cx="520" cy="132" rx="62" ry="22" /><ellipse cx="480" cy="140" rx="44" ry="18" /><ellipse cx="556" cy="116" rx="34" ry="18" /></g>
        <g opacity="0.85"><ellipse cx="120" cy="84" rx="58" ry="19" /><ellipse cx="160" cy="70" rx="36" ry="17" /><ellipse cx="84" cy="74" rx="30" ry="14" /></g>
        <g opacity="0.8"><ellipse cx="330" cy="44" rx="44" ry="14" /><ellipse cx="300" cy="50" rx="30" ry="11" /></g>
      </g>
      <Ridge far="#b9cee0" />
      <Pine x={52} y={366} s={1.35} />
      <Pine x={108} y={388} s={1} />
      <Pine x={584} y={362} s={1.2} />
      {/* the lift */}
      <path d="M-10 96 L650 150" stroke={INK} strokeWidth="2.5" />
      <g transform="translate(592 0)"><path d="M0 145 L0 400" stroke="#3b4a5c" strokeWidth="9" /><path d="M-22 141 L22 149" stroke="#3b4a5c" strokeWidth="7" strokeLinecap="round" /></g>
      <g className="skw-sway" style={{ transformOrigin: '296px 120px' }} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M296 120 L296 176 M296 176 Q250 176 250 196 L250 238 M296 176 Q342 176 342 196 L342 238" stroke={INK} strokeWidth="3.5" />
        <rect x="290" y="114" width="12" height="9" rx="2" fill={INK} />
        {/* skier, left seat */}
        <path d="M274 236 L274 268" stroke="#14324e" strokeWidth="12" />
        <path d="M256 280 L296 272 M252 290 L292 282" stroke="#f4ba68" strokeWidth="5" />
        <rect x="266" y="264" width="17" height="11" rx="4" fill={INK} />
        <path d="M274 232 L274 204" stroke="#e2452f" strokeWidth="21" />
        <Head x={275} y={186} lens="#f4ba68" />
        {/* snowboarder, right seat */}
        <path d="M318 236 L320 266" stroke="#1f4a3a" strokeWidth="12" />
        <path d="M296 282 L346 262" stroke="#e2452f" strokeWidth="8" />
        <rect x="312" y="260" width="17" height="11" rx="4" fill={INK} transform="rotate(-20 320 266)" />
        <path d="M318 232 L318 204" stroke="#f4ba68" strokeWidth="21" />
        <Head x={319} y={186} lens="#a5d9f4" />
        <path d="M244 238 L348 238" stroke={INK} strokeWidth="6" />
        <path d="M250 214 L342 214" stroke={INK} strokeWidth="3" />
      </g>
    </>
  );
}

export function SkiScene({ mood }: { mood: Mood }) {
  return (
    <svg className={`skw-scene skw-scene--${mood}`} viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {mood === 'bluebird' ? <Bluebird /> : mood === 'powder' ? <Powder /> : mood === 'sunny' ? <Sunny /> : <Cruiser />}
    </svg>
  );
}

/** A small mark for a coming ski day (on the date buttons). */
export function MoodMark({ mood }: { mood: Mood }) {
  return (
    <svg className="skw-mark" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      {mood === 'powder' ? (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M8 1.5v13M2.4 4.8l11.2 6.4M13.6 4.8L2.4 11.2" /></g>
      ) : mood === 'cruiser' ? (
        <path d="M1 13 L6 5 L8.5 9 L10.5 6.5 L15 13Z" fill="currentColor" />
      ) : (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="8" cy="8" r="3.2" fill="currentColor" stroke="none" />
          <path d="M8 1v1.8M8 13.2V15M1 8h1.8M13.2 8H15M3 3l1.3 1.3M11.7 11.7L13 13M13 3l-1.3 1.3M4.3 11.7L3 13" />
        </g>
      )}
    </svg>
  );
}
