// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК: игровые данные — персонажи, карты, ранги
// ─────────────────────────────────────────────────────────────
import type { Rect } from './core';

export type AbilityId =
  | 'egg'
  | 'shadow'
  | 'slide'
  | 'veil'
  | 'cyclone'
  | 'quack'
  | 'drum'
  | 'grace'
  | 'zen'
  | 'steal'
  | 'claw'
  | 'tongue';

export interface CreatureLook {
  body: string;
  belly: string;
  accent: string;
  beak: string;
  kind: 'bird' | 'beast';
  ears: 'none' | 'cat' | 'round' | 'tuft' | 'horns';
  tail: 'fan' | 'short' | 'bushy' | 'flat' | 'fluffy' | 'long' | 'none';
  crest: boolean;
  mask: boolean;
  neck: 'short' | 'long';
  eyeSize: number;
  scale: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  kind: 'Птица' | 'Зверь';
  desc: string;
  ability: AbilityId;
  abilityName: string;
  abilityDesc: string;
  abilityCd: number;
  hp: number;
  speed: number;
  damage: number;
  range: number;
  peckCd: number;
  lunge: number;
  armor: number;
  radius: number;
  stars: { power: number; speed: number; defense: number; difficulty: number };
  look: CreatureLook;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'chicken',
    name: 'Кура',
    title: 'Несушка-подрывник',
    kind: 'Птица',
    desc: 'Спокойная, упитанная и опасная. Её яйца взрываются — не путать с обычными.',
    ability: 'egg',
    abilityName: 'Яйцо-бомба',
    abilityDesc: 'Метает яйцо, которое взрывается при попадании и наносит 40 урона по площади.',
    abilityCd: 7,
    hp: 100,
    speed: 212,
    damage: 22,
    range: 48,
    peckCd: 0.55,
    lunge: 190,
    armor: 1,
    radius: 22,
    stars: { power: 3, speed: 3, defense: 3, difficulty: 1 },
    look: { body: '#f6f2ea', belly: '#ffffff', accent: '#e0402f', beak: '#f2a03d', kind: 'bird', ears: 'tuft', tail: 'fan', crest: true, mask: false, neck: 'short', eyeSize: 1, scale: 1 },
  },
  {
    id: 'raven',
    name: 'Ворон',
    title: 'Тень с клювом',
    kind: 'Птица',
    desc: 'Быстрый и хитрый. Исчезает — и появляется за спиной.',
    ability: 'shadow',
    abilityName: 'Шаг в тени',
    abilityDesc: 'Телепорт на 240 единиц в сторону прицела и 0.7 сек невидимости.',
    abilityCd: 6,
    hp: 85,
    speed: 246,
    damage: 20,
    range: 46,
    peckCd: 0.5,
    lunge: 210,
    armor: 1,
    radius: 21,
    stars: { power: 3, speed: 5, defense: 2, difficulty: 3 },
    look: { body: '#2b2f45', belly: '#3b4162', accent: '#6f7bb8', beak: '#4a4a55', kind: 'bird', ears: 'none', tail: 'fan', crest: false, mask: false, neck: 'short', eyeSize: 1, scale: 0.98 },
  },
  {
    id: 'penguin',
    name: 'Пингвин',
    title: 'Танк на брюхе',
    kind: 'Птица',
    desc: 'Медленный, толстокожий и неудержимый, когда разгонится.',
    ability: 'slide',
    abilityName: 'Скольжение на брюхе',
    abilityDesc: 'Разгон на 0.5 сек: мощный удар с огромным отбросом всех на пути.',
    abilityCd: 8,
    hp: 135,
    speed: 186,
    damage: 26,
    range: 50,
    peckCd: 0.66,
    lunge: 180,
    armor: 0.88,
    radius: 24,
    stars: { power: 4, speed: 2, defense: 5, difficulty: 2 },
    look: { body: '#232838', belly: '#f7f9ff', accent: '#f2c14e', beak: '#f28c28', kind: 'bird', ears: 'none', tail: 'short', crest: false, mask: false, neck: 'short', eyeSize: 1, scale: 1.05 },
  },
  {
    id: 'owl',
    name: 'Сова',
    title: 'Ночной охотник',
    kind: 'Птица',
    desc: 'Мудрая, зоркая и очень не любит яркий свет. Ночью видит всё.',
    ability: 'veil',
    abilityName: 'Ночная мгла',
    abilityDesc: 'Вспышка тьмы: все враги рядом слепнут на 2.4 сек и теряют точность.',
    abilityCd: 11,
    hp: 95,
    speed: 202,
    damage: 21,
    range: 48,
    peckCd: 0.55,
    lunge: 195,
    armor: 1,
    radius: 22,
    stars: { power: 3, speed: 3, defense: 3, difficulty: 3 },
    look: { body: '#8a6a4b', belly: '#e8d9c0', accent: '#5b4229', beak: '#e0a33c', kind: 'bird', ears: 'tuft', tail: 'short', crest: false, mask: false, neck: 'short', eyeSize: 1.5, scale: 1 },
  },
  {
    id: 'parrot',
    name: 'Попугай',
    title: 'Ураган из тропиков',
    kind: 'Птица',
    desc: 'Шумный, яркий и крутится как бешеный. Отражает всё, что летит.',
    ability: 'cyclone',
    abilityName: 'Вихрь',
    abilityDesc: '1 сек вращения: затягивает врагов, бьёт их и отбивает снаряды.',
    abilityCd: 9,
    hp: 90,
    speed: 226,
    damage: 19,
    range: 46,
    peckCd: 0.5,
    lunge: 200,
    armor: 1,
    radius: 21,
    stars: { power: 3, speed: 4, defense: 2, difficulty: 3 },
    look: { body: '#e8452c', belly: '#ffd23f', accent: '#2f9e6e', beak: '#f5f0e6', kind: 'bird', ears: 'none', tail: 'long', crest: true, mask: false, neck: 'short', eyeSize: 1, scale: 0.98 },
  },
  {
    id: 'duck',
    name: 'Утка',
    title: 'Гроза пруда',
    kind: 'Птица',
    desc: 'Крякает так, что всё живое разбегается. Особенно еноты.',
    ability: 'quack',
    abilityName: 'Кряк страха',
    abilityDesc: 'Оглушающий крик: враги рядом в панике бегут 1.5 сек и получают 12 урона.',
    abilityCd: 8,
    hp: 100,
    speed: 216,
    damage: 20,
    range: 48,
    peckCd: 0.5,
    lunge: 200,
    armor: 1,
    radius: 22,
    stars: { power: 3, speed: 4, defense: 3, difficulty: 2 },
    look: { body: '#ffd23f', belly: '#fff3c4', accent: '#f28c28', beak: '#f28c28', kind: 'bird', ears: 'none', tail: 'short', crest: false, mask: false, neck: 'short', eyeSize: 1, scale: 1 },
  },
  {
    id: 'woodpecker',
    name: 'Дятел',
    title: 'Живая дрель',
    kind: 'Птица',
    desc: 'Стучит со скоростью 20 ударов в секунду. Деревья боятся.',
    ability: 'drum',
    abilityName: 'Барабанная дробь',
    abilityDesc: 'Серия из 6 молниеносных ударов — 72 урона тому, кто не успеет отойти.',
    abilityCd: 7,
    hp: 90,
    speed: 232,
    damage: 14,
    range: 44,
    peckCd: 0.4,
    lunge: 205,
    armor: 1,
    radius: 20,
    stars: { power: 4, speed: 4, defense: 2, difficulty: 3 },
    look: { body: '#2b2b31', belly: '#f6f2ea', accent: '#e0402f', beak: '#8b8b95', kind: 'bird', ears: 'none', tail: 'flat', crest: true, mask: false, neck: 'short', eyeSize: 1, scale: 0.95 },
  },
  {
    id: 'flamingo',
    name: 'Фламинго',
    title: 'Балерина болот',
    kind: 'Птица',
    desc: 'Грация, розовый пух и полная неуязвимость. Красиво уходит от ударов.',
    ability: 'grace',
    abilityName: 'Грация',
    abilityDesc: '1.8 сек неуязвимости, +35 здоровья и рывок скорости.',
    abilityCd: 10,
    hp: 105,
    speed: 220,
    damage: 18,
    range: 54,
    peckCd: 0.55,
    lunge: 195,
    armor: 1,
    radius: 22,
    stars: { power: 2, speed: 4, defense: 4, difficulty: 2 },
    look: { body: '#ff7fa8', belly: '#ffc2d6', accent: '#e8452c', beak: '#2b2b31', kind: 'bird', ears: 'none', tail: 'fluffy', crest: false, mask: false, neck: 'long', eyeSize: 1, scale: 1 },
  },
  {
    id: 'capybara',
    name: 'Капибара',
    title: 'Дзен-мастер',
    kind: 'Зверь',
    desc: 'Самый спокойный зверь на арене. Пока не клюнут — тогда держитесь.',
    ability: 'zen',
    abilityName: 'Дзен',
    abilityDesc: 'Мгновенно лечит 30 здоровья и выпускает ауру, замедляющую врагов рядом.',
    abilityCd: 9,
    hp: 165,
    speed: 178,
    damage: 24,
    range: 50,
    peckCd: 0.7,
    lunge: 175,
    armor: 0.85,
    radius: 26,
    stars: { power: 4, speed: 2, defense: 5, difficulty: 1 },
    look: { body: '#9a6b45', belly: '#c39a70', accent: '#5b3d26', beak: '#5b3d26', kind: 'beast', ears: 'round', tail: 'none', crest: false, mask: false, neck: 'short', eyeSize: 0.8, scale: 1.15 },
  },
  {
    id: 'raccoon',
    name: 'Енот',
    title: 'Полоскун-воришка',
    kind: 'Зверь',
    desc: 'Берёт чужое и не отдаёт. Причём чужое — это ваше здоровье.',
    ability: 'steal',
    abilityName: 'Кража со рывком',
    abilityDesc: 'Рывок 300 единиц: при попадании крадёт 30 здоровья врага себе.',
    abilityCd: 7,
    hp: 90,
    speed: 236,
    damage: 18,
    range: 46,
    peckCd: 0.46,
    lunge: 205,
    armor: 1,
    radius: 21,
    stars: { power: 3, speed: 5, defense: 2, difficulty: 4 },
    look: { body: '#6d727d', belly: '#c9ced8', accent: '#2b2b31', beak: '#2b2b31', kind: 'beast', ears: 'cat', tail: 'bushy', crest: false, mask: true, neck: 'short', eyeSize: 1.1, scale: 1 },
  },
  {
    id: 'cat',
    name: 'Кошка',
    title: 'Девять жизней',
    kind: 'Зверь',
    desc: 'Рыжая, злая и очень быстрая. Комбо из трёх ударов лапами.',
    ability: 'claw',
    abilityName: 'Тройной удар',
    abilityDesc: 'Три рывка с ударами когтями подряд — 15 урона каждый и подброс.',
    abilityCd: 6,
    hp: 95,
    speed: 242,
    damage: 17,
    range: 44,
    peckCd: 0.42,
    lunge: 210,
    armor: 1,
    radius: 20,
    stars: { power: 3, speed: 5, defense: 2, difficulty: 4 },
    look: { body: '#e8853c', belly: '#ffd9ae', accent: '#b85a1e', beak: '#d96a8a', kind: 'beast', ears: 'cat', tail: 'long', crest: false, mask: false, neck: 'short', eyeSize: 1.1, scale: 0.95 },
  },
  {
    id: 'frog',
    name: 'Лягушка',
    title: 'Болото-снайпер',
    kind: 'Зверь',
    desc: 'Далеко не убежишь: язык достанет откуда угодно.',
    ability: 'tongue',
    abilityName: 'Хваткий язык',
    abilityDesc: 'Выстрел языком: притягивает врага к себе и наносит 18 урона.',
    abilityCd: 7,
    hp: 100,
    speed: 206,
    damage: 20,
    range: 46,
    peckCd: 0.55,
    lunge: 195,
    armor: 1,
    radius: 22,
    stars: { power: 3, speed: 3, defense: 3, difficulty: 3 },
    look: { body: '#5bbf4a', belly: '#c9f0a0', accent: '#2f7a2a', beak: '#2f7a2a', kind: 'beast', ears: 'none', tail: 'none', crest: false, mask: false, neck: 'short', eyeSize: 1.6, scale: 1 },
  },
];

export const charById = (id: string) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

// ── карты ─────────────────────────────────────────────────────
export type ZoneKind = 'mud' | 'water' | 'lava' | 'ice' | 'wind';
export interface Zone extends Rect {
  kind: ZoneKind;
  dirX?: number;
  dirY?: number;
  power?: number;
  round?: boolean;
}
export type DecorKind =
  | 'tree'
  | 'pine'
  | 'palm'
  | 'fence'
  | 'hay'
  | 'rock'
  | 'crate'
  | 'barrel'
  | 'lamp'
  | 'cactus'
  | 'flower'
  | 'snowman'
  | 'umbrella'
  | 'tire'
  | 'skull'
  | 'grass'
  | 'puddle'
  | 'sign';
export interface Decor {
  kind: DecorKind;
  x: number;
  y: number;
  s?: number;
  r?: number;
  tint?: string;
}
export type MapMechanic = 'mud' | 'ice' | 'wind' | 'waves' | 'lava';

export interface MapDef {
  id: string;
  name: string;
  mechanic: MapMechanic;
  mechanicName: string;
  mechanicDesc: string;
  desc: string;
  w: number;
  h: number;
  sky: string;
  sky2: string;
  ground: string;
  ground2: string;
  obstacle: string;
  obstacleTop: string;
  outline: string;
  obstacles: Rect[];
  zones: Zone[];
  decor: Decor[];
  spawns: { x: number; y: number }[];
}

const W = 2000;
const H = 1300;
/** симметричное отражение по центру арены */
const mirror = (r: Rect): Rect[] => [
  r,
  { x: W - r.x - r.w, y: r.y, w: r.w, h: r.h },
  { x: r.x, y: H - r.y - r.h, w: r.w, h: r.h },
  { x: W - r.x - r.w, y: H - r.y - r.h, w: r.w, h: r.h },
];

export const MAPS: MapDef[] = [
  {
    id: 'farm',
    name: 'Ферма',
    mechanic: 'mud',
    mechanicName: 'Грязевые лужи',
    mechanicDesc: 'Лужи грязи замедляют всех, кто в них влезет.',
    desc: 'Утренний двор, стога сена и очень подозрительная тишина.',
    w: W,
    h: H,
    sky: '#8ecae6',
    sky2: '#b7e2f0',
    ground: '#7cb85a',
    ground2: '#5f9c44',
    obstacle: '#8a5a34',
    obstacleTop: '#d9a441',
    outline: '#4a2f18',
    obstacles: [
      ...mirror({ x: 250, y: 220, w: 150, h: 110 }),
      ...mirror({ x: 620, y: 150, w: 70, h: 240 }),
      { x: 900, y: 560, w: 200, h: 180 },
      ...mirror({ x: 380, y: 620, w: 260, h: 44 }),
      ...mirror({ x: 1500, y: 1000, w: 44, h: 220 }),
    ],
    zones: [
      { kind: 'mud', x: 760, y: 900, w: 260, h: 150, round: true },
      { kind: 'mud', x: 1010, y: 250, w: 220, h: 140, round: true },
      { kind: 'mud', x: 250, y: 480, w: 200, h: 130, round: true },
      { kind: 'mud', x: 1560, y: 700, w: 210, h: 140, round: true },
    ],
    decor: [
      { kind: 'hay', x: 320, y: 275, s: 1 },
      { kind: 'fence', x: 510, y: 640, s: 1 },
      { kind: 'tree', x: 120, y: 120, s: 1.1 },
      { kind: 'tree', x: 1860, y: 1180, s: 1.15 },
      { kind: 'flower', x: 900, y: 980, s: 1 },
      { kind: 'flower', x: 1180, y: 460, s: 1 },
      { kind: 'grass', x: 700, y: 400, s: 1 },
      { kind: 'grass', x: 1350, y: 900, s: 1 },
      { kind: 'sign', x: 1000, y: 760, s: 1 },
    ],
    spawns: [
      { x: 180, y: 180 },
      { x: 1820, y: 180 },
      { x: 180, y: 1120 },
      { x: 1820, y: 1120 },
    ],
  },
  {
    id: 'ice',
    name: 'Ледяное озеро',
    mechanic: 'ice',
    mechanicName: 'Скользкий лёд',
    mechanicDesc: 'Весь пол — каток: разгон и занос на поворотах.',
    desc: 'Полынья, сугробы и эскимосская хижина посреди замёрзшего озера.',
    w: W,
    h: H,
    sky: '#cfe6f7',
    sky2: '#eaf6ff',
    ground: '#cfe4f2',
    ground2: '#a9cde6',
    obstacle: '#5d7f9c',
    obstacleTop: '#f2f8ff',
    outline: '#3d5a73',
    obstacles: [
      { x: 880, y: 540, w: 240, h: 220 },
      ...mirror({ x: 300, y: 300, w: 130, h: 130 }),
      ...mirror({ x: 1500, y: 800, w: 120, h: 200 }),
      { x: 760, y: 120, w: 480, h: 60 },
      { x: 760, y: 1120, w: 480, h: 60 },
    ],
    zones: [
      { kind: 'ice', x: 0, y: 0, w: W, h: H },
      { kind: 'water', x: 560, y: 480, w: 180, h: 340, round: true },
      { kind: 'water', x: 1260, y: 480, w: 180, h: 340, round: true },
    ],
    decor: [
      { kind: 'snowman', x: 200, y: 200, s: 1 },
      { kind: 'snowman', x: 1800, y: 1100, s: 1.1 },
      { kind: 'pine', x: 120, y: 1000, s: 1.1 },
      { kind: 'pine', x: 1880, y: 200, s: 1.2 },
      { kind: 'pine', x: 640, y: 1180, s: 1 },
      { kind: 'rock', x: 1400, y: 180, s: 1 },
    ],
    spawns: [
      { x: 180, y: 180 },
      { x: 1820, y: 180 },
      { x: 180, y: 1120 },
      { x: 1820, y: 1120 },
    ],
  },
  {
    id: 'junk',
    name: 'Свалка',
    mechanic: 'wind',
    mechanicName: 'Вентиляторы',
    mechanicDesc: 'Промышленные вентиляторы сдувают всех, кто попадёт в поток.',
    desc: 'Контейнеры, покрышки и ветер, от которого слетают перья.',
    w: W,
    h: H,
    sky: '#5c6470',
    sky2: '#8d97a5',
    ground: '#7d8288',
    ground2: '#62676d',
    obstacle: '#3f6ea5',
    obstacleTop: '#6fa8dc',
    outline: '#22303f',
    obstacles: [
      ...mirror({ x: 300, y: 220, w: 340, h: 80 }),
      ...mirror({ x: 250, y: 900, w: 80, h: 260 }),
      { x: 880, y: 400, w: 240, h: 90 },
      { x: 880, y: 810, w: 240, h: 90 },
      ...mirror({ x: 760, y: 620, w: 90, h: 90 }),
    ],
    zones: [
      { kind: 'wind', x: 640, y: 0, w: 120, h: H, dirX: 1, dirY: 0, power: 300 },
      { kind: 'wind', x: 1240, y: 0, w: 120, h: H, dirX: -1, dirY: 0, power: 300 },
      { kind: 'water', x: 1000, y: 560, w: 220, h: 180, round: true },
      { kind: 'water', x: 120, y: 620, w: 160, h: 140, round: true },
      { kind: 'water', x: 1720, y: 560, w: 160, h: 140, round: true },
    ],
    decor: [
      { kind: 'tire', x: 470, y: 260, s: 1 },
      { kind: 'tire', x: 290, y: 1000, s: 1 },
      { kind: 'barrel', x: 1500, y: 320, s: 1 },
      { kind: 'barrel', x: 1740, y: 950, s: 1 },
      { kind: 'crate', x: 1180, y: 640, s: 1 },
      { kind: 'crate', x: 820, y: 640, s: 1 },
      { kind: 'lamp', x: 200, y: 480, s: 1 },
      { kind: 'lamp', x: 1800, y: 800, s: 1 },
      { kind: 'skull', x: 1050, y: 300, s: 1 },
    ],
    spawns: [
      { x: 180, y: 180 },
      { x: 1820, y: 180 },
      { x: 180, y: 1120 },
      { x: 1820, y: 1120 },
    ],
  },
  {
    id: 'beach',
    name: 'Пляж',
    mechanic: 'waves',
    mechanicName: 'Прилив',
    mechanicDesc: 'Каждые 12 секунд накатывает волна и сдувает всех к центру.',
    desc: 'Песок, пальмы и океан, который явно что-то замышляет.',
    w: W,
    h: H,
    sky: '#7fd4e8',
    sky2: '#c9f2f7',
    ground: '#f0dca4',
    ground2: '#e0c47f',
    obstacle: '#a8794f',
    obstacleTop: '#7fc46a',
    outline: '#6d4a28',
    obstacles: [
      ...mirror({ x: 420, y: 300, w: 90, h: 90 }),
      ...mirror({ x: 1420, y: 880, w: 90, h: 90 }),
      { x: 940, y: 240, w: 120, h: 120 },
      { x: 940, y: 940, w: 120, h: 120 },
      ...mirror({ x: 700, y: 610, w: 150, h: 80 }),
    ],
    zones: [
      { kind: 'water', x: 0, y: H - 150, w: W, h: 150 },
      { kind: 'water', x: 0, y: 0, w: W, h: 90 },
      { kind: 'water', x: 860, y: 560, w: 280, h: 180, round: true },
    ],
    decor: [
      { kind: 'palm', x: 180, y: 220, s: 1.2 },
      { kind: 'palm', x: 1820, y: 1080, s: 1.25 },
      { kind: 'palm', x: 1650, y: 260, s: 1 },
      { kind: 'palm', x: 350, y: 1040, s: 1.05 },
      { kind: 'umbrella', x: 1100, y: 400, s: 1 },
      { kind: 'umbrella', x: 700, y: 900, s: 1 },
      { kind: 'rock', x: 600, y: 620, s: 1 },
      { kind: 'rock', x: 1450, y: 700, s: 1.1 },
      { kind: 'flower', x: 1250, y: 620, s: 1 },
    ],
    spawns: [
      { x: 180, y: 180 },
      { x: 1820, y: 180 },
      { x: 180, y: 1050 },
      { x: 1820, y: 1050 },
    ],
  },
  {
    id: 'lava',
    name: 'Каньон',
    mechanic: 'lava',
    mechanicName: 'Лава',
    mechanicDesc: 'Озёра лавы жгут всех, кто сунется. 16 урона в секунду.',
    desc: 'Раскалённые камни, черепа и реки магмы между ними.',
    w: W,
    h: H,
    sky: '#3a1f2b',
    sky2: '#6b2d3a',
    ground: '#6b4a3f',
    ground2: '#54382f',
    obstacle: '#4a3428',
    obstacleTop: '#8a6a52',
    outline: '#241611',
    obstacles: [
      ...mirror({ x: 300, y: 260, w: 180, h: 100 }),
      ...mirror({ x: 260, y: 880, w: 100, h: 180 }),
      { x: 900, y: 580, w: 200, h: 140 },
      ...mirror({ x: 780, y: 300, w: 90, h: 90 }),
      ...mirror({ x: 1130, y: 900, w: 90, h: 90 }),
    ],
    zones: [
      { kind: 'lava', x: 620, y: 480, w: 220, h: 340, round: true },
      { kind: 'lava', x: 1160, y: 480, w: 220, h: 340, round: true },
      { kind: 'lava', x: 0, y: 560, w: 160, h: 180, round: true },
      { kind: 'lava', x: 1840, y: 560, w: 160, h: 180, round: true },
    ],
    decor: [
      { kind: 'skull', x: 200, y: 640, s: 1 },
      { kind: 'skull', x: 1800, y: 620, s: 1.1 },
      { kind: 'cactus', x: 520, y: 200, s: 1 },
      { kind: 'cactus', x: 1480, y: 1100, s: 1.1 },
      { kind: 'rock', x: 1000, y: 180, s: 1.2 },
      { kind: 'rock', x: 1000, y: 1130, s: 1.2 },
      { kind: 'sign', x: 1000, y: 460, s: 1 },
    ],
    spawns: [
      { x: 180, y: 180 },
      { x: 1820, y: 180 },
      { x: 180, y: 1120 },
      { x: 1820, y: 1120 },
    ],
  },
];

export const mapById = (id: string) => MAPS.find((m) => m.id === id) ?? MAPS[0];

// ── ранги ─────────────────────────────────────────────────────
export interface RankDef {
  id: string;
  name: string;
  min: number;
  color: string;
}
export const RANKS: RankDef[] = [
  { id: 'bronze', name: 'Бронза', min: 0, color: '#c8834f' },
  { id: 'silver', name: 'Серебро', min: 900, color: '#bcc9d8' },
  { id: 'gold', name: 'Золото', min: 1100, color: '#f5c542' },
  { id: 'platinum', name: 'Платина', min: 1300, color: '#7fe3d4' },
  { id: 'diamond', name: 'Алмаз', min: 1500, color: '#8fb8ff' },
  { id: 'legend', name: 'Легенда', min: 1700, color: '#ff7ab8' },
];
export const DIV_SIZE = 50;

export function rankOf(rating: number) {
  let r = RANKS[0];
  for (const x of RANKS) if (rating >= x.min) r = x;
  return r;
}
/** «Золото II» и прогресс до следующего ранга */
export function rankInfo(rating: number) {
  const r = rankOf(rating);
  const next = RANKS[RANKS.indexOf(r) + 1];
  const isLegend = !next;
  const span = isLegend ? 400 : next.min - r.min;
  const div = isLegend ? 1 : 4 - Math.min(3, Math.floor((rating - r.min) / DIV_SIZE));
  const roman = ['IV', 'III', 'II', 'I'];
  const label = isLegend ? r.name : `${r.name} ${roman[4 - div]}`;
  const from = isLegend ? r.min : r.min + (4 - div) * DIV_SIZE;
  const to = isLegend ? r.min + 400 : from + DIV_SIZE;
  const progress = clamp01((rating - from) / (to - from));
  return { rank: r, label, progress, isLegend, next };
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export const START_RATING = 1000;

// ── имена ботов ───────────────────────────────────────────────
export const BOT_NAMES = [
  'Пельмень', 'Кот_Бегемот', 'xX_Клюв_Xx', 'Гоша_Кря', 'Сырок', 'Тапок', 'Батон228',
  'ПернатыйБосс', 'Курочка_Ряба', 'Вжух', 'Капибара_Ксю', 'Няшка', 'Шушпанчик',
  'Дядя_Вова', 'Пикачу', 'Булочка', 'Крабик', 'Злой_Гусь', 'Чебурек', 'Сова_Учёная',
  'Молния', 'Пончик', 'Квак_Мастер', 'Лис_Алиса', 'Барсик', 'Ёж_Колючий', 'Игорь_2007',
  'Утка_Норрис', 'Ворона_Карл', 'Тигр_Тима', 'Кекс', 'Перец', 'Дракончик',
  'Сырник', 'Мандарин', 'Плюшка', 'Шмель', 'Кабанчик', 'Филин_Филя', 'Жаба_Ква',
  'Курильщик', 'Гусь_Хулиган', 'Попугай_Кеша', 'Снегирь', 'Цыпа', 'Индюк',
];
export const BOT_TAGS = ['', '', '', '[клан Клюв]', '[Бульки]', '[Пик-Пик]', '[Абоба]', '[Перья]'];
