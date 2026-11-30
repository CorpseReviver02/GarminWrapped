// components/sports.ts — The four sport colours as literal Tailwind classes (tokens in globals.css).
import type { SportKey } from '../lib/trends';

export const SPORTS: Record<SportKey, { label: string; bg: string; fill: string }> = {
  run:   { label: 'Run',   bg: 'bg-run',   fill: 'fill-run' },
  bike:  { label: 'Bike',  bg: 'bg-bike',  fill: 'fill-bike' },
  swim:  { label: 'Swim',  bg: 'bg-swim',  fill: 'fill-swim' },
  other: { label: 'Other', bg: 'bg-other', fill: 'fill-other' },
};

export const sportOfType = (type: string): SportKey =>
  type === 'Running' ? 'run' : type === 'Cycling' ? 'bike' : type === 'Swimming' ? 'swim' : 'other';
