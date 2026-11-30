// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: профиль игрока, рейтинг (ELO для 5×5), история
// ─────────────────────────────────────────────────────────────
import { BOT_NAMES, BOT_TAGS, START_RATING, charById } from './game/data';
import { pick, randInt, clamp } from './game/core';

export interface MatchRecord {
  t: number;
  mode: 'ranked' | 'training';
  mapId: string;
  mapName: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  dmg: number;
  towers: number;
  delta: number;
  rating: number;
  charId: string;
  duration: number;
}

export interface LeaderEntry {
  name: string;
  rating: number;
  wins: number;
  games: number;
  charId: string;
  you?: boolean;
}

export interface Profile {
  v: number;
  name: string;
  rating: number;
  peak: number;
  wins: number;
  games: number;
  kills: number;
  deaths: number;
  charId: string;
  charStats: Record<string, { games: number; kills: number; wins: number }>;
  history: MatchRecord[];
  leaderboard: LeaderEntry[];
  createdAt: number;
}

export const PROFILE_KEY = 'pikpik.profile.v1';
const ADJECTIVES = ['Быстрый', 'Злой', 'Милый', 'Толстый', 'Хитрый', 'Сонный', 'Дикий', 'Плюшевый', 'Отважный', 'Пушистый'];

export function defaultProfile(): Profile {
  const name = `${pick(ADJECTIVES)} ${pick(BOT_NAMES).replace(/_/g, ' ')}`;
  const p: Profile = {
    v: 1,
    name,
    rating: START_RATING,
    peak: START_RATING,
    wins: 0,
    games: 0,
    kills: 0,
    deaths: 0,
    charId: 'chicken',
    charStats: {},
    history: [],
    leaderboard: [],
    createdAt: Date.now(),
  };
  seedLeaderboard(p);
  return p;
}

function seedLeaderboard(p: Profile) {
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5).slice(0, 20);
  p.leaderboard = names.map((n) => {
    const games = randInt(5, 80);
    const wins = randInt(0, games);
    return { name: n, rating: 1700 - randInt(0, 800), wins, games, charId: 'chicken' };
  });
  p.leaderboard.sort((a, b) => b.rating - a.rating);
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Profile>;
      const d = defaultProfile();
      const merged: Profile = { ...d, ...p, charStats: p.charStats ?? {}, history: p.history ?? [], leaderboard: p.leaderboard?.length ? p.leaderboard : d.leaderboard };
      return merged;
    }
  } catch {
    /* ignore */
  }
  return defaultProfile();
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export const expectedScore = (rating: number, oppRating: number) => 1 / (1 + Math.pow(10, (oppRating - rating) / 400));

export function eloDelta(p: Profile, oppRatings: number[], win: boolean, K = 34): number {
  const opp = oppRatings.length ? oppRatings.reduce((a, b) => a + b, 0) / oppRatings.length : START_RATING;
  const exp = expectedScore(p.rating, opp);
  return Math.round(K * ((win ? 1 : 0) - exp));
}

export function recordMatch(p: Profile, rec: Omit<MatchRecord, 't' | 'rating'>): Profile {
  const delta = rec.mode === 'ranked' ? rec.delta : 0;
  const rating = clamp(p.rating + delta, 0, 9999);
  const cs = p.charStats[rec.charId] ?? { games: 0, kills: 0, wins: 0 };
  cs.games += 1;
  cs.kills += rec.kills;
  if (rec.win) cs.wins += 1;
  const np: Profile = {
    ...p,
    rating,
    peak: Math.max(p.peak, rating),
    games: p.games + (rec.mode === 'ranked' ? 1 : 0),
    wins: p.wins + (rec.mode === 'ranked' && rec.win ? 1 : 0),
    kills: p.kills + rec.kills,
    deaths: p.deaths + rec.deaths,
    charStats: { ...p.charStats, [rec.charId]: cs },
    history: [{ ...rec, t: Date.now(), rating }, ...p.history].slice(0, 24),
  };
  updateLeaderboard(np);
  return np;
}

/** лидерборд живёт своей жизнью: боты играют матчи, рейтинг плывёт */
export function updateLeaderboard(p: Profile) {
  const lb = p.leaderboard.map((e) => (e.you ? e : { ...e, games: e.games + randInt(0, 2), rating: clamp(e.rating + randInt(-25, 25), 100, 2300) }));
  lb.forEach((e) => {
    if (!e.you && e.wins < e.games) e.wins = Math.max(0, Math.min(e.games, e.wins + randInt(0, 2)));
  });
  const you: LeaderEntry = { name: p.name, rating: p.rating, wins: p.wins, games: p.games, charId: p.charId, you: true };
  const others = lb.filter((e) => !e.you).sort((a, b) => b.rating - a.rating).slice(0, 24);
  p.leaderboard = [...others, you].sort((a, b) => b.rating - a.rating).slice(0, 25);
}

export const winRate = (p: Profile) => (p.games ? Math.round((p.wins / p.games) * 100) : 0);
export const kd = (p: Profile) => (p.deaths ? (p.kills / p.deaths).toFixed(2) : p.kills.toFixed(2));
export const randomName = () => `${pick(ADJECTIVES)} ${pick(BOT_NAMES).replace(/_/g, ' ')}`;
export const randomTag = () => pick(BOT_TAGS);
export { charById };
