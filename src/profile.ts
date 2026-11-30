// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: профиль игрока, рейтинг (ELO), лидерборд, история
// ─────────────────────────────────────────────────────────────
import { BOT_NAMES, BOT_TAGS, START_RATING, charById } from './game/data';
import { clamp, pick, randInt } from './game/core';

export type Mode = 'ffa' | 'duel' | 'training';

export interface MatchRecord {
  t: number;
  mode: Mode;
  mapId: string;
  mapName: string;
  place: number;
  players: number;
  kos: number;
  deaths: number;
  delta: number;
  rating: number;
  charId: string;
  win: boolean;
}

export interface LeaderEntry {
  name: string;
  rating: number;
  wins: number;
  games: number;
  charId: string;
  you?: boolean;
}

export interface Settings {
  sfx: boolean;
  music: boolean;
  shake: boolean;
}

export interface Profile {
  v: number;
  name: string;
  rating: number;
  peak: number;
  wins: number;
  games: number;
  kos: number;
  deaths: number;
  charId: string;
  mode: 'ffa' | 'duel';
  charStats: Record<string, { games: number; kos: number; wins: number }>;
  preferredMaps: string[];
  history: MatchRecord[];
  leaderboard: LeaderEntry[];
  settings: Settings;
  createdAt: number;
}

const KEY = 'pikpik.profile.v1';
const ADJECTIVES = ['Быстрый', 'Злой', 'Милый', 'Толстый', 'Хитрый', 'Сонный', 'Дикий', 'Плюшевый'];

const randName = (used: Set<string>) => {
  for (let i = 0; i < 60; i++) {
    const n = `${pick(ADJECTIVES)}${pick(['Гусь', 'Кот', 'Ворон', 'Кура', 'Ёж', 'Пёс', 'Краб', 'Филин'])}${randInt(10, 999)}`;
    if (!used.has(n)) {
      used.add(n);
      return n;
    }
  }
  const n = `Игрок${randInt(1000, 9999)}`;
  used.add(n);
  return n;
};

const genLeaderboard = (rating: number): LeaderEntry[] => {
  const used = new Set<string>();
  const out: LeaderEntry[] = [];
  for (let i = 0; i < 19; i++) {
    const spread = (i - 9.5) * 46;
    out.push({
      name: chanceTag() ? `${pick(BOT_TAGS)} ${pick(BOT_NAMES)}` : pick(BOT_NAMES),
      rating: Math.max(420, Math.round(rating + spread + randInt(-30, 30))),
      wins: randInt(3, 220),
      games: 0,
      charId: pick(Object.keys(CHAR_IDS)),
    });
  }
  for (const e of out) e.games = e.wins + randInt(2, 120);
  out.push({ name: randName(used), rating: rating + randInt(-40, 40), wins: randInt(5, 60), games: 0, charId: 'chicken' });
  for (const e of out) if (!e.games) e.games = e.wins + randInt(2, 60);
  return out.sort((a, b) => b.rating - a.rating).slice(0, 20);
};

const chanceTag = () => Math.random() < 0.35;
const CHAR_IDS = ['chicken', 'raven', 'penguin', 'owl', 'parrot', 'duck', 'woodpecker', 'flamingo', 'capybara', 'raccoon', 'cat', 'frog'];

export function defaultProfile(): Profile {
  const p: Profile = {
    v: 1,
    name: '',
    rating: START_RATING,
    peak: START_RATING,
    wins: 0,
    games: 0,
    kos: 0,
    deaths: 0,
    charId: 'chicken',
    mode: 'ffa',
    charStats: {},
    preferredMaps: [],
    history: [],
    leaderboard: genLeaderboard(START_RATING),
    settings: { sfx: true, music: true, shake: true },
    createdAt: Date.now(),
  };
  return p;
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw) as Partial<Profile>;
    const base = defaultProfile();
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      charStats: parsed.charStats ?? {},
      history: parsed.history ?? [],
      leaderboard: parsed.leaderboard?.length ? parsed.leaderboard : base.leaderboard,
      preferredMaps: parsed.preferredMaps ?? [],
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* приватный режим — молча игнорируем */
  }
}

export const randomName = () => {
  const used = new Set<string>();
  return randName(used);
};

/** Ожидаемый результат по ELO против среднего рейтинга соперников */
export const expectedScore = (rating: number, oppRating: number) => 1 / (1 + Math.pow(10, (oppRating - rating) / 400));

export interface EloResult {
  delta: number;
  rating: number;
  expected: number;
}

/** score: 1 = победа, 0.6/0.3/0 — места в FFA */
export function applyElo(p: Profile, oppRatings: number[], score: number, K = 34): EloResult {
  const avg = oppRatings.length ? oppRatings.reduce((a, b) => a + b, 0) / oppRatings.length : p.rating;
  const expected = expectedScore(p.rating, avg);
  const delta = Math.round(K * (score - expected));
  const rating = Math.max(100, p.rating + delta);
  return { delta: rating - p.rating, rating, expected };
}

/** Возвращает место игрока (1 = первый) и нормированный счёт для ELO */
export function scoreForPlace(place: number, total: number) {
  if (total <= 1) return 1;
  const t = (place - 1) / (total - 1); // 0..1
  return 1 - t * 0.85;
}

export function recordMatch(
  p: Profile,
  r: {
    mode: Mode;
    mapId: string;
    mapName: string;
    place: number;
    players: number;
    kos: number;
    deaths: number;
    delta: number;
    rating: number;
    win: boolean;
  },
) {
  p.history.unshift({ t: Date.now(), ...r, charId: p.charId });
  if (p.history.length > 24) p.history.length = 24;
  p.games++;
  p.kos += r.kos;
  p.deaths += r.deaths;
  if (r.win) p.wins++;
  p.rating = r.rating;
  p.peak = Math.max(p.peak, r.rating);
  const cs = p.charStats[p.charId] ?? { games: 0, kos: 0, wins: 0 };
  cs.games++;
  cs.kos += r.kos;
  if (r.win) cs.wins++;
  p.charStats[p.charId] = cs;
  updateLeaderboard(p);
  saveProfile(p);
}

export function updateLeaderboard(p: Profile) {
  const list = p.leaderboard.filter((e) => !e.you);
  // лёгкий «дрейф» рейтинга ботов, чтобы таблица жила
  for (const e of list) e.rating = clamp(e.rating + randInt(-14, 14), 380, 2600);
  list.push({ name: p.name || 'Вы', rating: p.rating, wins: p.wins, games: p.games, charId: p.charId, you: true });
  list.sort((a, b) => b.rating - a.rating);
  p.leaderboard = list.slice(0, 20);
  const idx = p.leaderboard.findIndex((e) => e.you);
  if (idx < 0) {
    // игрок выпал из топ-20 — всё равно показываем его строчку в конце
    p.leaderboard.push({ name: p.name || 'Вы', rating: p.rating, wins: p.wins, games: p.games, charId: p.charId, you: true });
  }
}

export const winRate = (p: Profile) => (p.games ? Math.round((p.wins / p.games) * 100) : 0);
export const kd = (p: Profile) => (p.deaths ? (p.kos / p.deaths).toFixed(2) : p.kos.toFixed(2));
export { charById };
