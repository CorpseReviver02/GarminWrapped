// components/StoryMode.tsx — Full-screen "Play your year" recap.
// One stat per scene: a blown-up sport/stat motif behind condensed bib-number type on a
// single-hue field. Every field shares one lightness/chroma recipe, so scenes read as a set.
// The dashboard supplies the content (scenes); this component owns the look and motion.

import { useEffect, useRef, useState } from 'react';
import {
  X, ChevronDown, Download,
  Flag, Receipt, Route, Timer, TrendingUp, Gauge, Flame, Mountain,
  Footprints, Moon, Trophy, Bike, Activity, Waves, Dumbbell,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import * as htmlToImage from 'html-to-image';

export type PaletteKey = 'ember' | 'gold' | 'moss' | 'tide' | 'dusk' | 'rose' | 'night';
export type MotifKey =
  | 'flag' | 'receipt' | 'route' | 'timer' | 'trending' | 'gauge' | 'flame' | 'mountain'
  | 'footprints' | 'moon' | 'trophy' | 'bike' | 'run' | 'swim' | 'strength' | 'hike' | 'rower';

export type StoryStat = { label: string; value: string };

export type StoryScene = {
  key: string;
  palette: PaletteKey;
  motif: MotifKey;
  eyebrow: string;
  headline: string;
  caption?: string;
  footnote?: string;
  kind?: 'stat' | 'summary';
  stats?: StoryStat[];
};

type Palette = { bg: string; accent: string };

// Peers: same L and C per stop, only the hue moves. 'night' is the receipt: the dashboard's navy + gold.
const field = (h: number, c = 1) =>
  `linear-gradient(170deg in oklch, oklch(0.2 ${0.06 * c} ${h}) 0%, oklch(0.36 ${0.15 * c} ${h}) 66%, oklch(0.47 ${0.18 * c} ${h}) 100%)`;
const PALETTES: Record<PaletteKey, Palette> = {
  ember: { bg: field(45),  accent: 'oklch(0.88 0.12 60)' },
  gold:  { bg: field(80),  accent: 'oklch(0.92 0.13 92)' },
  moss:  { bg: field(150, 0.75), accent: 'oklch(0.9 0.13 150)' },
  tide:  { bg: field(225), accent: 'oklch(0.9 0.1 215)' },
  dusk:  { bg: field(275), accent: 'oklch(0.88 0.09 280)' },
  rose:  { bg: field(10),  accent: 'oklch(0.88 0.1 15)' },
  night: { bg: field(262, 0.5), accent: 'oklch(0.82 0.14 85)' },
};

const MOTIF_ICONS: Record<MotifKey, LucideIcon> = {
  flag: Flag, receipt: Receipt, route: Route, timer: Timer, trending: TrendingUp, gauge: Gauge,
  flame: Flame, mountain: Mountain, footprints: Footprints, moon: Moon, trophy: Trophy,
  bike: Bike, run: Activity, swim: Waves, strength: Dumbbell, hike: Mountain, rower: Waves,
};

export default function StoryMode({ scenes, onClose, fileBase = 'FitnessWrapped' }: { scenes: StoryScene[]; onClose: () => void; fileBase?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRefs = useRef<Array<HTMLElement | null>>([]);
  const [visible, setVisible] = useState<boolean[]>(() => scenes.map(() => false));
  const [activeIdx, setActiveIdx] = useState(0);
  // Where keyboard navigation is headed; ahead of activeIdx while a jump is still settling.
  const navIdx = useRef(0);
  const [saving, setSaving] = useState(false);

  // Save the scene currently in view as a PNG (the shareable artifact).
  const saveActiveScene = async () => {
    const node = sceneRefs.current[activeIdx];
    if (!node || saving) return;
    setSaving(true);
    try {
      const dataUrl = await htmlToImage.toPng(node, {
        cacheBust: true,
        pixelRatio: 2,
        width: node.offsetWidth,
        height: node.offsetHeight,
      });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${fileBase}_${scenes[activeIdx]?.key ?? 'scene'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Failed to save scene image', err);
    } finally {
      setSaving(false);
    }
  };

  // Lock background scroll while open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Keyboard: Escape closes; arrows / Page / Home / End move between scenes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown';
      const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp';
      const first = e.key === 'Home';
      const last = e.key === 'End';
      if (!fwd && !back && !first && !last) return;
      e.preventDefault();
      const target = first
        ? 0
        : last
          ? scenes.length - 1
          : back
            ? Math.max(0, navIdx.current - 1)
            : Math.min(scenes.length - 1, navIdx.current + 1);
      navIdx.current = target;
      // Keyboard moves are instant: people press faster than any transition finishes.
      sceneRefs.current[target]?.scrollIntoView({ behavior: 'instant' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, scenes.length]);

  // Move focus into the dialog on open so keyboard users start in context.
  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  // Reveal scenes as they enter; track the active one for the counter + rail.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idx = Number((entry.target as HTMLElement).dataset.idx);
          if (entry.isIntersecting) {
            setVisible((prev) => (prev[idx] ? prev : prev.map((v, i) => (i === idx ? true : v))));
            if (entry.intersectionRatio >= 0.5) { setActiveIdx(idx); navIdx.current = idx; }
          }
        }
      },
      { root, threshold: [0.25, 0.5, 0.75] }
    );
    sceneRefs.current.forEach((el) => { if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [scenes.length]);

  const scrollToScene = (idx: number) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sceneRefs.current[idx]?.scrollIntoView({ behavior: reduce ? 'instant' : 'smooth' });
  };

  return (
    <div className="fade-in fixed inset-0 z-50 bg-black text-white" role="dialog" aria-modal="true" aria-label="Your year — story mode">
      {/* Scene counter — the sequence is real, so the count is information, not decoration. */}
      <div className="fixed top-6 left-5 z-20 text-sm tabular-nums text-white/75" aria-live="polite">
        {activeIdx + 1} <span className="text-white/55">of {scenes.length}</span>
      </div>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close story"
        className="press fixed top-4 right-4 z-20 h-11 w-11 rounded-full bg-black/25 hover:bg-black/40 border border-white/15 flex items-center justify-center text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
      >
        <X className="w-5 h-5" />
      </button>

      <button
        type="button"
        onClick={saveActiveScene}
        disabled={saving}
        aria-label="Save this scene as an image"
        className="press fixed top-4 right-[4.25rem] z-20 h-11 px-4 rounded-full bg-black/25 hover:bg-black/40 border border-white/15 flex items-center gap-2 text-white text-sm font-medium disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
      >
        <Download className="w-4 h-4" />
        <span className="hidden sm:inline">{saving ? 'Saving…' : 'Save image'}</span>
      </button>

      <div className="fixed right-2 top-1/2 -translate-y-1/2 z-20 flex flex-col">
        {scenes.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-label={`Go to ${s.eyebrow}`}
            onClick={() => scrollToScene(i)}
            aria-current={i === activeIdx ? 'step' : undefined}
            className="group relative grid h-6 w-6 place-items-center focus:outline-none"
          >
            {/* 24px hit area around an 8px dot */}
            <span
              className={`block w-2 rounded-full transition-[height,background-color] duration-200 ease-[var(--ease-in-out)] group-focus-visible:ring-2 group-focus-visible:ring-white/80 ${
                i === activeIdx ? 'h-5 bg-white' : 'h-2 bg-white/40 group-hover:bg-white/70'
              }`}
            />
          </button>
        ))}
      </div>

      <div ref={containerRef} tabIndex={-1} className="h-full overflow-y-auto snap-y snap-mandatory outline-none">
        {scenes.map((s, i) => {
          const pal = PALETTES[s.palette];
          const Motif = MOTIF_ICONS[s.motif];
          const shown = visible[i];
          const corner = i % 2 === 0
            ? 'sm:left-auto sm:top-auto sm:right-[-14%] sm:bottom-[-16%]'
            : 'sm:right-auto sm:bottom-auto sm:left-[-14%] sm:top-[-14%]';
          return (
            <section
              key={s.key}
              data-idx={i}
              ref={(el) => { sceneRefs.current[i] = el; }}
              className="relative h-full snap-start snap-always flex items-center justify-center overflow-hidden"
              style={{ background: pal.bg }}
            >
              {/* Blown-up motif — the signature: the sport/stat as ambient background art */}
              <div
                aria-hidden
                className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 sm:translate-x-0 sm:translate-y-0 ${corner} pointer-events-none transition-[opacity,scale] duration-700 ease-[var(--ease-out)] motion-reduce:transition-none motion-reduce:opacity-[0.13] motion-reduce:scale-100 ${
                  shown ? 'opacity-[0.13] scale-100' : 'opacity-0 scale-[1.06]'
                }`}
                style={{ width: '92vmin', height: '92vmin', color: pal.accent }}
              >
                <Motif className="w-full h-full" strokeWidth={1} />
              </div>

              {/* Legibility scrim */}
              <div aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(70% 56% at 50% 50%, rgb(0 0 0 / 0.28), transparent 78%)' }} />

              {/* Content */}
              <div className={`stage relative z-10 mx-auto w-full max-w-4xl pl-6 pr-12 sm:px-12 ${shown ? 'is-shown' : ''}`}>
                <p className="text-base sm:text-lg font-medium" style={{ color: pal.accent }}>{s.eyebrow}</p>
                {s.kind === 'summary' ? (
                  <>
                    <h2 className="display mt-3 text-white [text-wrap:balance]" style={{ fontSize: 'clamp(2.75rem, 10vw, 5rem)' }}>
                      {s.headline}
                    </h2>
                    <dl className="mt-8 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5 border-t border-white/15 pt-6">
                      {(s.stats ?? []).map((st) => (
                        <div key={st.label} className="min-w-0">
                          <dt className="text-sm text-white/70">{st.label}</dt>
                          <dd className="mt-1 text-xl sm:text-2xl font-medium tracking-tight text-white truncate">{st.value}</dd>
                        </div>
                      ))}
                    </dl>
                    {s.footnote && <p className="mt-8 text-base text-white/80">{s.footnote}</p>}
                  </>
                ) : (
                  <>
                    <h2 className="display mt-4 text-white [text-wrap:balance] break-words" style={{ fontSize: s.headline.length > 18 ? 'clamp(2.75rem, 9vw, 6rem)' : 'clamp(3.5rem, 16vw, 10rem)' }}>
                      {s.headline}
                    </h2>
                    {s.caption && (
                      <p className="mt-6 max-w-[36ch] text-white/90 [text-wrap:pretty]" style={{ fontSize: 'clamp(1.125rem, 3.6vw, 1.5rem)' }}>
                        {s.caption}
                      </p>
                    )}
                    {s.footnote && <p className="mt-6 text-base font-medium" style={{ color: pal.accent }}>{s.footnote}</p>}
                  </>
                )}
              </div>

              {i === 0 && scenes.length > 1 && activeIdx === 0 && (
                <p className="absolute bottom-8 left-6 sm:left-12 flex items-center gap-1.5 text-sm text-white/70">
                  <ChevronDown className="w-4 h-4" strokeWidth={2} aria-hidden /> Scroll or press ↓
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
