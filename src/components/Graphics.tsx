// Raven's minimal graphics ("Night Post"): the raven, the night it flies
// through, and a wax-sealed message. Decorative (aria-hidden), except
// StateTrack, which also labels the current state for screen readers.

import { STATES, type HandoffState } from "../lib/types";

const INK = "#17141F";
const NIGHT = "#1B1730";
const SHEEN = "#5B47E0";
const LINE = "#CDC7D9";

/**
 * The Raven mark (same shapes as public/raven.svg), centred on (x, y) and
 * `w` units wide. `outline` adds a light edge so it reads on dark skies.
 */
function RavenMark({ x, y, w, outline }: { x: number; y: number; w: number; outline?: string }) {
  const k = w / 420; // the mark's artwork is ~420 units wide, centred near (458, 392)
  return (
    <g transform={`translate(${x} ${y}) scale(${k}) translate(-458 -392)`}>
      <g transform="rotate(13 682 424)">
        <rect x={609} y={376} width={146} height={96} rx={11} fill="#85C5F3" />
        <path d="M616 384 L682 432 L750 384" fill="none" stroke="#FBF8F1" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path
        fill="#0B0E14"
        stroke={outline ?? "none"}
        strokeWidth={outline ? 1.6 / k : 0}
        strokeLinejoin="round"
        d="M275 445 C238 402 234 318 281 264 C316 223 372 205 428 223 L620 314 C645 325 661 343 667 362 L626 372 C572 386 516 401 470 415 C456 450 430 478 386 489 L346 571 L326 511 L248 561 Z"
      />
      <circle cx={412} cy={318} r={30} fill="#FBF8F1" />
    </g>
  );
}

/**
 * Home: the raven carries the task out at night and brings the status back.
 * Laid out on a 24-unit padding grid: every element keeps the same distance
 * from the panel edges, and the scene is mirrored around the centre line.
 */
export function FlightPath() {
  const W = 460, H = 180, P = 24;
  const R = 26;                       // you / them circles
  const cy = (P + 28 + (H - P - 13)) / 2; // midway between raven centre and pill centre
  const leftX = P + R, rightX = W - P - R, midX = W / 2;
  const ravenY = P + 28;              // raven artwork is ~56 units tall
  const pillY = H - P - 26;           // pill is 26 tall
  const moon = { x: W - P - 16, y: P + 16 };
  const stars = [[64, 34], [120, 58], [168, 28], [292, 30], [340, 56], [96, 150], [364, 150], [150, 96], [310, 98]];
  // Arcs leave each circle at the same angle and pass through the raven / pill centres.
  const ex = 20, ey = 17;
  const outY = cy - ey, backY = cy + ey;
  const outC = (ravenY - 0.25 * outY) / 0.75;
  const backC = (pillY + 13 - 0.25 * backY) / 0.75;
  return (
    <svg className="gfx gfx-flight" viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <rect width={W} height={H} rx={20} fill={NIGHT} />
      <mask id="raven-moon">
        <rect x={moon.x - 20} y={moon.y - 20} width={40} height={40} fill="#fff" />
        <circle cx={moon.x + 8} cy={moon.y - 6} r={14} fill="#000" />
      </mask>
      <circle cx={moon.x} cy={moon.y} r={16} fill="#F4F0FF" mask="url(#raven-moon)" />
      {stars.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.6 : 1.1} fill="#fff" opacity={i % 2 ? 0.5 : 0.85} />
      ))}
      <path d={`M${leftX + ex} ${outY} C ${leftX + 100} ${outC}, ${rightX - 100} ${outC}, ${rightX - ex} ${outY}`}
        fill="none" stroke="#B7ABFF" strokeWidth={1.6} strokeDasharray="2 7" strokeLinecap="round" />
      <path d={`M${leftX + ex} ${backY} C ${leftX + 100} ${backC}, ${rightX - 100} ${backC}, ${rightX - ex} ${backY}`}
        fill="none" stroke="#5A5378" strokeWidth={1.6} strokeDasharray="2 7" strokeLinecap="round" />
      <circle cx={leftX} cy={cy} r={R} fill="#2A2545" stroke="#B7ABFF" strokeWidth={1.4} />
      <text x={leftX} y={cy + 4} textAnchor="middle" className="gfx-mono" style={{ fill: "#fff" }}>YOU</text>
      <circle cx={rightX} cy={cy} r={R} fill="#2A2545" stroke="#B7ABFF" strokeWidth={1.4} />
      <text x={rightX} y={cy + 4} textAnchor="middle" className="gfx-mono" style={{ fill: "#fff" }}>THEM</text>
      <g className="gfx-fly">
        <RavenMark x={midX} y={ravenY} w={64} outline="#B7ABFF" />
      </g>
      <g transform={`translate(${midX - 44} ${pillY})`}>
        <rect x={0} y={0} width={88} height={26} rx={13} fill="#DCF3EA" />
        <circle cx={22} cy={13} r={3.5} fill="#1E9A72" />
        <text x={32} y={17.5} className="gfx-mono" style={{ fill: "#1E9A72" }}>DONE</text>
      </g>
    </svg>
  );
}

/** Receiver card corner: a small postage stamp. */
export function Stamp() {
  return (
    <svg className="gfx gfx-stamp" viewBox="0 0 76 88" aria-hidden>
      <g transform="rotate(6 38 44)">
        <path
          d="M6 6h64v76H6z"
          fill="#fff"
          stroke={LINE}
          strokeWidth={1.4}
          strokeDasharray="3 3"
        />
        <rect x={12} y={12} width={52} height={52} rx={3} fill={NIGHT} />
        <circle cx={52} cy={22} r={5} fill="#F4F0FF" />
        <circle cx={55} cy={20} r={4.4} fill={NIGHT} />
        <RavenMark x={38} y={42} w={40} outline="#B7ABFF" />
        <text x={38} y={76} textAnchor="middle" className="gfx-mono gfx-tiny">RAVEN POST</text>
      </g>
    </svg>
  );
}

/** Sender view: where the task is on its way to Done. */
export function StateTrack({ state }: { state: HandoffState }) {
  const steps: HandoffState[] = ["sent", "got_it", "in_progress", "done"];
  const blocked = state === "blocked";
  const reached = blocked ? 2 : steps.indexOf(state);
  return (
    <div className="track" role="img" aria-label={`Progress: ${STATES[state].label}`}>
      {steps.map((s, i) => {
        const on = i <= reached;
        const current = !blocked && i === reached;
        const isBlockedNode = blocked && i === 2;
        return (
          <div key={s} className={`track-step${on ? " on" : ""}${current ? " current" : ""}${isBlockedNode ? " blocked" : ""}`}>
            <span className="track-dot" />
            <span className="track-label">{isBlockedNode ? "Blocked" : STATES[s].label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Empty states: the raven waiting on its perch. */
export function Perch({ variant = "wait" }: { variant?: "wait" | "lost" }) {
  return (
    <svg className="gfx gfx-perch" viewBox="0 0 220 120" aria-hidden>
      {variant === "wait" ? (
        <path d="M150 30 c 20 -18 48 -6 40 14 c -6 14 -28 10 -24 -4" fill="none" stroke={LINE} strokeWidth={1.6} strokeDasharray="2 6" strokeLinecap="round" />
      ) : (
        <>
          <path d="M140 52 C 160 20, 196 24, 204 8" fill="none" stroke={LINE} strokeWidth={1.6} strokeDasharray="2 6" strokeLinecap="round" />
          <text x={188} y={52} className="gfx-q" style={{ fill: SHEEN }}>?</text>
        </>
      )}
      <RavenMark x={112} y={60} w={92} />
      <path d="M30 96 H190" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      <path d="M150 96 l14 -10" stroke={INK} strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

/** Small check drawn when the receiver marks Done. */
export function DoneCheck() {
  return (
    <svg className="gfx-check" viewBox="0 0 24 24" aria-hidden>
      <circle cx={12} cy={12} r={10} fill="none" stroke="#1E9A72" strokeWidth={2} />
      <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#1E9A72" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
