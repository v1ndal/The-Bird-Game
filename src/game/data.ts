// ─────────────────────────────────────────────────────────────
//  ПИК-ПИК 3D: игровые данные — 20 персонажей (2 спека + происхождение),
//  10 карт-биомов, ранги, имена ботов
// ─────────────────────────────────────────────────────────────

// ── эффекты способностей (движок исполняет эти примитивы) ────
export type Effect =
  | { t: 'dash'; speed: number; dur: number; dmg: number; kb: number; invis?: number; steal?: number; repeat?: number; interval?: number; color?: string }
  | { t: 'teleport'; dist: number; invis: number }
  | {
      t: 'projectile';
      speed: number;
      range: number;
      dmg: number;
      aoe?: number;
      count?: number;
      spread?: number;
      pierce?: boolean;
      pull?: boolean;
      slowHit?: number;
      leaveZone?: { dur: number; radius: number; dps?: number; slow?: number };
      color: string;
    }
  | { t: 'cone'; range: number; angle: number; dmg: number; kb: number; hits: number; interval: number; blind?: number; color?: string }
  | { t: 'nova'; radius: number; dmg: number; kb: number; fear?: number; blind?: number; slow?: number; pull?: boolean; stun?: number; color?: string }
  | { t: 'spin'; dur: number; radius: number; dps: number; pull?: boolean; reflect?: boolean; color?: string }
  | { t: 'buff'; dur: number; invuln?: number; heal?: number; hot?: number; speed?: number; shield?: number; dmgMul?: number }
  | { t: 'aura'; dur: number; radius: number; slow?: number; dps?: number; healAllies?: number }
  | { t: 'zone'; dur: number; radius: number; dps?: number; slow?: number; heal?: number; atSelf?: boolean; blind?: boolean; color: string }
  | { t: 'summon'; unit: 'chick' | 'beetle' | 'spirit'; count: number; dur: number; dmg: number; hp: number };

export interface Ability {
  id: string;
  name: string;
  desc: string;
  cd: number;
  target: 'aim' | 'self' | 'point';
  effects: Effect[];
}

export interface Look {
  body: string;
  belly: string;
  accent: string;
  beak: string;
  kind: 'bird' | 'beast';
  shape: 'round' | 'tall' | 'wide' | 'long';
  ears: 'none' | 'cat' | 'round' | 'tuft' | 'horns';
  tail: 'fan' | 'short' | 'bushy' | 'long' | 'fluffy' | 'flat' | 'none';
  crest: 'none' | 'comb' | 'feather' | 'crown';
  mask: boolean;
  neck: 'short' | 'long';
  legs: 'short' | 'long';
  wing: 'normal' | 'tiny' | 'big';
  eyeSize: number;
  scale: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  kind: 'Птица' | 'Зверь';
  origin: string;
  desc: string;
  role: 'Боец' | 'Танк' | 'Убийца' | 'Стрелок' | 'Поддержка';
  attackType: 'melee' | 'ranged';
  hp: number;
  speed: number;
  dmg: number;
  range: number;
  attackCd: number;
  armor: number;
  radius: number;
  stars: { power: number; speed: number; defense: number; difficulty: number };
  abilities: [Ability, Ability];
  look: Look;
}

const L = (o: Partial<Look>): Look => ({
  body: '#ffffff',
  belly: '#ffffff',
  accent: '#ff6b4a',
  beak: '#f2a03d',
  kind: 'bird',
  shape: 'round',
  ears: 'none',
  tail: 'fan',
  crest: 'none',
  mask: false,
  neck: 'short',
  legs: 'short',
  wing: 'normal',
  eyeSize: 1,
  scale: 1,
  ...o,
});

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'chicken', name: 'Кура', title: 'Несушка-подрывник', kind: 'Птица', role: 'Стрелок',
    origin: 'Родом с фермы «Три яйца». Однажды решила, что яйца — это боеприпасы, а не завтрак. С тех пор ферма закрыта, а Кура — в рейтинге.',
    desc: 'Универсальный стрелок: кидает яйца-бомбы и зовёт цыплят на подмогу.',
    attackType: 'melee', hp: 110, speed: 10.5, dmg: 24, range: 2.4, attackCd: 0.6, armor: 1, radius: 0.9,
    stars: { power: 3, speed: 3, defense: 3, difficulty: 1 },
    abilities: [
      { id: 'egg', name: 'Яйцо-бомба', desc: 'Метает яйцо, которое взрывается при попадании: 40 урона по площади.', cd: 8, target: 'aim', effects: [{ t: 'projectile', speed: 26, range: 34, dmg: 40, aoe: 8, color: '#fff6e0' }] },
      { id: 'chicks', name: 'Наседка', desc: 'Призывает 3 цыплят на 10 сек — они клюют всех врагов рядом.', cd: 16, target: 'self', effects: [{ t: 'summon', unit: 'chick', count: 3, dur: 10, dmg: 7, hp: 40 }] },
    ],
    look: L({ body: '#f6f2ea', belly: '#ffffff', accent: '#e0402f', beak: '#f2a03d', ears: 'tuft', tail: 'fan', crest: 'comb' }),
  },
  {
    id: 'raven', name: 'Ворон', title: 'Тень с клювом', kind: 'Птица', role: 'Убийца',
    origin: 'Городской вор Карл. Ворует всё блестящее: часы, кольца, рейтинговые очки. Говорят, он единственный, кто видел своё отражение и не испугался.',
    desc: 'Быстрый убийца: телепорт в тень и веер перьев.',
    attackType: 'ranged', hp: 90, speed: 12, dmg: 16, range: 13, attackCd: 0.55, armor: 1, radius: 0.85,
    stars: { power: 3, speed: 5, defense: 2, difficulty: 3 },
    abilities: [
      { id: 'shadow', name: 'Шаг в тени', desc: 'Телепорт на 20 метров в сторону прицела и 1 сек невидимости.', cd: 9, target: 'aim', effects: [{ t: 'teleport', dist: 20, invis: 1 }] },
      { id: 'feathers', name: 'Перьевой шквал', desc: 'Выпускает 5 перьев веером: по 10 урона каждому врагу.', cd: 7, target: 'aim', effects: [{ t: 'projectile', speed: 32, range: 26, dmg: 10, count: 5, spread: 0.7, color: '#2b2f45' }] },
    ],
    look: L({ body: '#2b2f45', belly: '#3b4162', accent: '#6f7bb8', beak: '#4a4a55', tail: 'fan', wing: 'big' }),
  },
  {
    id: 'penguin', name: 'Пингвин', title: 'Танк на брюхе', kind: 'Птица', role: 'Танк',
    origin: 'Бывший спасатель антарктического пляжа. Уволен за то, что спасал только тех, кто платил рыбой. Теперь спасает только себя — и очень успешно.',
    desc: 'Толстокожий танк с разгоном и ледяной бронёй.',
    attackType: 'melee', hp: 165, speed: 9, dmg: 28, range: 2.5, attackCd: 0.72, armor: 0.85, radius: 1.0,
    stars: { power: 4, speed: 2, defense: 5, difficulty: 2 },
    abilities: [
      { id: 'slide', name: 'Скольжение на брюхе', desc: 'Разгон на 0.6 сек: 30 урона и огромный отброс всех на пути.', cd: 10, target: 'aim', effects: [{ t: 'dash', speed: 32, dur: 0.6, dmg: 30, kb: 9, color: '#eaf6ff' }] },
      { id: 'icearmor', name: 'Ледяная броня', desc: 'Щит на 60 урона и 20 лечения на 5 сек.', cd: 14, target: 'self', effects: [{ t: 'buff', dur: 5, shield: 60, heal: 20 }] },
    ],
    look: L({ body: '#232838', belly: '#f7f9ff', accent: '#f2c14e', beak: '#f28c28', tail: 'short', wing: 'normal', scale: 1.08, shape: 'wide' }),
  },
  {
    id: 'owl', name: 'Сова', title: 'Ночной библиотекарь', kind: 'Птица', role: 'Убийца',
    origin: 'Триста лет следила за библиотекой. Когда читатели перестали возвращать книги, начала возвращать их сама. Вместе с читателями.',
    desc: 'Слепит врагов тьмой и бьёт из засады.',
    attackType: 'melee', hp: 100, speed: 10.5, dmg: 22, range: 2.5, attackCd: 0.58, armor: 1, radius: 0.9,
    stars: { power: 3, speed: 3, defense: 3, difficulty: 3 },
    abilities: [
      { id: 'veil', name: 'Ночная мгла', desc: 'Вспышка тьмы: все враги в радиусе 14 слепнут на 2.5 сек.', cd: 13, target: 'self', effects: [{ t: 'nova', radius: 14, dmg: 0, kb: 0, blind: 2.5, color: '#2b2f45' }] },
      { id: 'pounce', name: 'Бесшумный удар', desc: 'Прыжок на врага: 32 урона и 0.5 сек невидимости.', cd: 8, target: 'aim', effects: [{ t: 'dash', speed: 36, dur: 0.25, dmg: 32, kb: 4, invis: 0.5, color: '#8a6a4b' }] },
    ],
    look: L({ body: '#8a6a4b', belly: '#e8d9c0', accent: '#5b4229', beak: '#e0a33c', ears: 'tuft', tail: 'short', eyeSize: 1.5 }),
  },
  {
    id: 'parrot', name: 'Попугай', title: 'Бывший пират', kind: 'Птица', role: 'Стрелок',
    origin: 'Единственный выживший с «Чёрной Клювицы». Не потому что храбрый — потому что в момент боя прятался в бочке с ромом. Теперь ром заменяет рейтинг.',
    desc: 'Шумный стрелок: вихрь, отбивающий снаряды, и острые перья.',
    attackType: 'ranged', hp: 95, speed: 11.5, dmg: 15, range: 12, attackCd: 0.5, armor: 1, radius: 0.85,
    stars: { power: 3, speed: 4, defense: 2, difficulty: 3 },
    abilities: [
      { id: 'cyclone', name: 'Вихрь', desc: '1.2 сек вращения: затягивает врагов, 45 урона/сек и отбивает снаряды.', cd: 11, target: 'self', effects: [{ t: 'spin', dur: 1.2, radius: 6.5, dps: 45, pull: true, reflect: true, color: '#ffd23f' }] },
      { id: 'blades', name: 'Перья-лезвия', desc: '3 пробивающих пера: по 16 урона каждому врагу на линии.', cd: 8, target: 'aim', effects: [{ t: 'projectile', speed: 34, range: 30, dmg: 16, count: 3, spread: 0.25, pierce: true, color: '#2f9e6e' }] },
    ],
    look: L({ body: '#e8452c', belly: '#ffd23f', accent: '#2f9e6e', beak: '#f5f0e6', tail: 'long', crest: 'feather', wing: 'big' }),
  },
  {
    id: 'duck', name: 'Утка', title: 'Гроза пруда', kind: 'Птица', role: 'Поддержка',
    origin: 'Глава прудовой банды «Кря». Держит в страхе весь парк: лебеди платят ей дань хлебом, а голуби — вообще всем.',
    desc: 'Поддержка: пугает врагов и строит лечебный пруд.',
    attackType: 'melee', hp: 115, speed: 10.8, dmg: 21, range: 2.4, attackCd: 0.55, armor: 1, radius: 0.9,
    stars: { power: 2, speed: 4, defense: 3, difficulty: 2 },
    abilities: [
      { id: 'quack', name: 'Кряк страха', desc: 'Оглушающий крик: враги в радиусе 11 в панике бегут 1.5 сек и получают 14 урона.', cd: 10, target: 'self', effects: [{ t: 'nova', radius: 11, dmg: 14, kb: 6, fear: 1.5, color: '#ffd23f' }] },
      { id: 'pond', name: 'Целебный пруд', desc: 'Лужа на 6 сек: лечит союзников 12/сек и замедляет врагов на 50%.', cd: 13, target: 'point', effects: [{ t: 'zone', dur: 6, radius: 7, heal: 12, slow: 0.5, color: '#4aa8e8' }] }],
    look: L({ body: '#ffd23f', belly: '#fff3c4', accent: '#f28c28', beak: '#f28c28', tail: 'short' }),
  },
  {
    id: 'woodpecker', name: 'Дятел', title: 'Плотник с обидой', kind: 'Птица', role: 'Боец',
    origin: 'Тридцать лет долбил деревья, пока не понял, что деревья ему ничего не сделали. Переориентировался на тех, кто сделал.',
    desc: 'Серия быстрых ударов и тяжёлый сотрясающий удар.',
    attackType: 'melee', hp: 95, speed: 11.5, dmg: 15, range: 2.2, attackCd: 0.42, armor: 1, radius: 0.8,
    stars: { power: 4, speed: 4, defense: 2, difficulty: 3 },
    abilities: [
      { id: 'drum', name: 'Барабанная дробь', desc: '6 ударов подряд по 13 урона перед собой.', cd: 9, target: 'aim', effects: [{ t: 'cone', range: 5.5, angle: 0.9, dmg: 13, kb: 2, hits: 6, interval: 0.13, color: '#e0402f' }] },
      { id: 'concuss', name: 'Сотрясение', desc: 'Один тяжёлый удар: 34 урона и мощный отброс.', cd: 7, target: 'aim', effects: [{ t: 'cone', range: 6.5, angle: 0.6, dmg: 34, kb: 10, hits: 1, interval: 0, color: '#ffe066' }] },
    ],
    look: L({ body: '#2b2b31', belly: '#f6f2ea', accent: '#e0402f', beak: '#8b8b95', tail: 'flat', crest: 'comb', wing: 'normal', scale: 0.95 }),
  },
  {
    id: 'flamingo', name: 'Фламинго', title: 'Выпускница балета', kind: 'Птица', role: 'Боец',
    origin: 'Отчислена из балетной академии за «слишком агрессивное адажио». Теперь танцует на аренах — и партнёры после её пируэта не встают.',
    desc: 'Неуязвимая в танце, лечится и крутится как юла.',
    attackType: 'melee', hp: 115, speed: 11, dmg: 19, range: 2.7, attackCd: 0.58, armor: 1, radius: 0.9,
    stars: { power: 2, speed: 4, defense: 4, difficulty: 2 },
    abilities: [
      { id: 'grace', name: 'Грация', desc: '2 сек неуязвимости, +35 здоровья и рывок скорости.', cd: 13, target: 'self', effects: [{ t: 'buff', dur: 2, invuln: 2, hot: 18, speed: 1.25 }] },
      { id: 'pirouette', name: 'Пируэт', desc: '0.9 сек вращения: 40 урона/сек всем вокруг.', cd: 9, target: 'self', effects: [{ t: 'spin', dur: 0.9, radius: 6, dps: 40, color: '#ffc2d6' }] },
    ],
    look: L({ body: '#ff7fa8', belly: '#ffc2d6', accent: '#e8452c', beak: '#2b2b31', tail: 'fluffy', neck: 'long', legs: 'long' }),
  },
  {
    id: 'capybara', name: 'Капибара', title: 'Дзен-мастер', kind: 'Зверь', role: 'Танк',
    origin: 'Самый спокойный зверь на побережье. Медитирует в горячих источниках, а когда его клюют — просто ждёт. Они всегда уходят первыми. Или не уходят.',
    desc: 'Танк-целитель: чинит себя и замедляет врагов аурой.',
    attackType: 'melee', hp: 190, speed: 8.8, dmg: 25, range: 2.6, attackCd: 0.75, armor: 0.85, radius: 1.1,
    stars: { power: 4, speed: 2, defense: 5, difficulty: 1 },
    abilities: [
      { id: 'zen', name: 'Дзен', desc: 'Лечит 35 здоровья и выпускает ауру, замедляющую врагов на 45% (3 сек).', cd: 12, target: 'self', effects: [{ t: 'buff', dur: 3, heal: 35 }, { t: 'aura', dur: 3, radius: 9, slow: 0.45 }] },
      { id: 'hide', name: 'Крепкая шкура', desc: 'Щит на 80 урона на 6 сек.', cd: 16, target: 'self', effects: [{ t: 'buff', dur: 6, shield: 80 }] },
    ],
    look: L({ body: '#9a6b45', belly: '#c39a70', accent: '#5b3d26', beak: '#5b3d26', kind: 'beast', ears: 'round', tail: 'none', eyeSize: 0.8, scale: 1.2, shape: 'wide' }),
  },
  {
    id: 'raccoon', name: 'Енот', title: 'Полоскун-воришка', kind: 'Зверь', role: 'Убийца',
    origin: 'Работает ночным сантехником. Всё, что «нашёл» в подвалах, тщательно моет. Крадёт не ради выгоды — ради процесса.',
    desc: 'Крадёт здоровье и прячется в дыму.',
    attackType: 'melee', hp: 95, speed: 11.8, dmg: 19, range: 2.3, attackCd: 0.5, armor: 1, radius: 0.85,
    stars: { power: 3, speed: 5, defense: 2, difficulty: 4 },
    abilities: [
      { id: 'steal', name: 'Кража со рывком', desc: 'Рывок: при попадании крадёт 30 здоровья врага себе.', cd: 9, target: 'aim', effects: [{ t: 'dash', speed: 38, dur: 0.3, dmg: 12, kb: 3, steal: 30, color: '#9aa4b2' }] },
      { id: 'smoke', name: 'Дымовая завеса', desc: 'Облако дыма на 4 сек: враги внутри замедлены на 40% и слепнут.', cd: 12, target: 'self', effects: [{ t: 'zone', dur: 4, radius: 7, slow: 0.4, blind: true, atSelf: true, color: '#6d727d' }] },
    ],
    look: L({ body: '#6d727d', belly: '#c9ced8', accent: '#2b2b31', beak: '#2b2b31', kind: 'beast', ears: 'cat', tail: 'bushy', mask: true, eyeSize: 1.1 }),
  },
  {
    id: 'cat', name: 'Кошка', title: 'Девять жизней', kind: 'Зверь', role: 'Убийца',
    origin: 'Рыжая, злая и очень быстрая. Потратила восемь жизней на выяснение, кто главный. Девятую бережёт для финала.',
    desc: 'Комбо из трёх рывков когтями и защитный щит.',
    attackType: 'melee', hp: 100, speed: 12.2, dmg: 18, range: 2.2, attackCd: 0.45, armor: 1, radius: 0.8,
    stars: { power: 3, speed: 5, defense: 2, difficulty: 4 },
    abilities: [
      { id: 'claw', name: 'Тройной удар', desc: 'Три рывка подряд по 16 урона с подбросом.', cd: 9, target: 'aim', effects: [{ t: 'dash', speed: 40, dur: 0.18, dmg: 16, kb: 5, repeat: 3, interval: 0.32, color: '#ffd9ae' }] },
      { id: 'ninelives', name: 'Запасная жизнь', desc: 'Щит на 50 и лечение 9/сек на 6 сек.', cd: 15, target: 'self', effects: [{ t: 'buff', dur: 6, shield: 50, hot: 9 }] },
    ],
    look: L({ body: '#e8853c', belly: '#ffd9ae', accent: '#b85a1e', beak: '#d96a8a', kind: 'beast', ears: 'cat', tail: 'long', eyeSize: 1.1, scale: 0.95 }),
  },
  {
    id: 'frog', name: 'Лягушка', title: 'Болото-снайпер', kind: 'Зверь', role: 'Убийца',
    origin: 'Выросла на болоте, где училась одной вещи: всё, что движется, можно схватить языком. Оказалось, это универсальный навык.',
    desc: 'Хватает языком и кидает болотные бомбы.',
    attackType: 'melee', hp: 110, speed: 10.2, dmg: 21, range: 2.4, attackCd: 0.58, armor: 1, radius: 0.9,
    stars: { power: 3, speed: 3, defense: 3, difficulty: 3 },
    abilities: [
      { id: 'tongue', name: 'Хваткий язык', desc: 'Язык достаёт на 15 м: притягивает врага и наносит 20 урона.', cd: 8, target: 'aim', effects: [{ t: 'projectile', speed: 50, range: 15, dmg: 20, pull: true, color: '#e86a8a' }] },
      { id: 'swampbomb', name: 'Болотная бомба', desc: 'Снаряд во взрыве оставляет лужу на 4 сек: 12 урона/сек и замедление 50%.', cd: 11, target: 'point', effects: [{ t: 'projectile', speed: 22, range: 28, dmg: 14, aoe: 5, leaveZone: { dur: 4, radius: 6, dps: 12, slow: 0.5 }, color: '#5bbf4a' }] },
    ],
    look: L({ body: '#5bbf4a', belly: '#c9f0a0', accent: '#2f7a2a', beak: '#2f7a2a', kind: 'beast', tail: 'none', eyeSize: 1.7, shape: 'wide' }),
  },
  {
    id: 'goose', name: 'Гусь', title: 'Ужас парка', kind: 'Птица', role: 'Боец',
    origin: 'Единственная птица, которой боятся собаки. Охраняет парк с такой свирепостью, что администрация платит ему не жалованье, а «отступные».',
    desc: 'Мощный клюв с огромным отбросом и пугающее шипение.',
    attackType: 'melee', hp: 140, speed: 10.5, dmg: 30, range: 2.6, attackCd: 0.68, armor: 1, radius: 1.0,
    stars: { power: 5, speed: 3, defense: 4, difficulty: 2 },
    abilities: [
      { id: 'honkbite', name: 'Гусиный укус', desc: 'Мощный удар клювом: 30 урона и отброс 10 м.', cd: 7, target: 'aim', effects: [{ t: 'cone', range: 5, angle: 0.8, dmg: 30, kb: 10, hits: 1, interval: 0, color: '#ffffff' }] },
      { id: 'hiss', name: 'Шипение', desc: 'Враги в радиусе 8 пугаются на 1.3 сек и замедляются на 35%.', cd: 11, target: 'self', effects: [{ t: 'nova', radius: 8, dmg: 10, kb: 3, fear: 1.3, slow: 0.35, color: '#dfe8ee' }] },
    ],
    look: L({ body: '#f4f6f8', belly: '#ffffff', accent: '#f2a03d', beak: '#f2a03d', tail: 'short', neck: 'long', legs: 'long', scale: 1.12, shape: 'tall' }),
  },
  {
    id: 'swan', name: 'Лебедь', title: 'Хозяин озера', kind: 'Птица', role: 'Танк',
    origin: 'Считает озеро своей собственностью, а всех остальных — арендаторами. Арендаторы не платят. Начинается война.',
    desc: 'Танцует сквозь строй и бьёт крыльями.',
    attackType: 'melee', hp: 150, speed: 10, dmg: 24, range: 2.6, attackCd: 0.62, armor: 0.92, radius: 1.0,
    stars: { power: 3, speed: 3, defense: 5, difficulty: 2 },
    abilities: [
      { id: 'waltz', name: 'Вальс', desc: '3 сек ускорения на 40% и щит на 35.', cd: 11, target: 'self', effects: [{ t: 'buff', dur: 3, speed: 1.4, shield: 35 }] },
      { id: 'wingslap', name: 'Королевский взмах', desc: 'Удар крыльями: 26 урона и отброс всех в радиусе 8.', cd: 9, target: 'self', effects: [{ t: 'nova', radius: 8, dmg: 26, kb: 9, color: '#ffffff' }] },
    ],
    look: L({ body: '#ffffff', belly: '#ffffff', accent: '#f2a03d', beak: '#f2a03d', tail: 'short', neck: 'long', legs: 'long', crest: 'crown', scale: 1.15, shape: 'tall' }),
  },
  {
    id: 'peacock', name: 'Павлин', title: 'Светская львица', kind: 'Птица', role: 'Поддержка',
    origin: 'Родилась на модном показе и с тех пор уверена, что всё происходит вокруг неё. В целом — не ошибается: когда она раскрывает хвост, все замирают.',
    desc: 'Слепит хвостом и принимает невозможные позы.',
    attackType: 'melee', hp: 110, speed: 10.5, dmg: 21, range: 2.4, attackCd: 0.58, armor: 1, radius: 0.9,
    stars: { power: 2, speed: 3, defense: 4, difficulty: 2 },
    abilities: [
      { id: 'fan', name: 'Хвост-веер', desc: 'Ослепляющий веер: 20 урона и слепота 1.2 сек перед собой.', cd: 10, target: 'aim', effects: [{ t: 'cone', range: 6, angle: 1.3, dmg: 20, kb: 5, hits: 1, interval: 0, blind: 1.2, color: '#2f9e6e' }] },
      { id: 'glamour', name: 'Гламур', desc: 'Неуязвимость 1.2 сек и ускорение 20% на 3 сек.', cd: 13, target: 'self', effects: [{ t: 'buff', dur: 3, invuln: 1.2, speed: 1.2 }] },
    ],
    look: L({ body: '#2f6fb8', belly: '#7fc46a', accent: '#2f9e6e', beak: '#f5f0e6', tail: 'fan', crest: 'crown', scale: 1.08, shape: 'tall' }),
  },
  {
    id: 'toucan', name: 'Тукан', title: 'Торговец фруктами', kind: 'Птица', role: 'Стрелок',
    origin: 'Самый громкий торговец джунглей. Продаёт фрукты по тройной цене, а недовольным клиентам — по голове клювом.',
    desc: 'Огромный клюв и фруктовый залп.',
    attackType: 'ranged', hp: 105, speed: 10.2, dmg: 17, range: 12.5, attackCd: 0.6, armor: 1, radius: 0.9,
    stars: { power: 4, speed: 3, defense: 3, difficulty: 2 },
    abilities: [
      { id: 'bigbeak', name: 'Мощный клюв', desc: 'Удар огромным клювом: 38 урона перед собой.', cd: 8, target: 'aim', effects: [{ t: 'cone', range: 5.5, angle: 0.5, dmg: 38, kb: 7, hits: 1, interval: 0, color: '#ffd23f' }] },
      { id: 'fruitvolley', name: 'Фруктовый залп', desc: '4 фрукта веером: по 12 урона с маленьким взрывом.', cd: 9, target: 'aim', effects: [{ t: 'projectile', speed: 28, range: 26, dmg: 12, aoe: 3, count: 4, spread: 0.6, color: '#e8452c' }] },
    ],
    look: L({ body: '#1b1b22', belly: '#ffd23f', accent: '#e8452c', beak: '#f2a03d', tail: 'short', scale: 1.05 }),
  },
  {
    id: 'bullfinch', name: 'Снегирь', title: 'Зимний почтальон', kind: 'Птица', role: 'Стрелок',
    origin: 'Разносит письма в метель, когда никто не летает. Письма не читает, но знает все секреты района. И использует их.',
    desc: 'Замедляющие снежки и метель.',
    attackType: 'ranged', hp: 100, speed: 10.8, dmg: 15, range: 13, attackCd: 0.55, armor: 1, radius: 0.8,
    stars: { power: 2, speed: 4, defense: 3, difficulty: 2 },
    abilities: [
      { id: 'snowball', name: 'Снежок', desc: 'Снежок на 30 м: 18 урона и замедление 40% на 2.5 сек.', cd: 7, target: 'aim', effects: [{ t: 'projectile', speed: 30, range: 30, dmg: 18, slowHit: 2.5, color: '#eaf6ff' }] },
      { id: 'blizzard', name: 'Метель', desc: 'Зона метели на 5 сек: 10 урона/сек и замедление 50%.', cd: 13, target: 'point', effects: [{ t: 'zone', dur: 5, radius: 8, dps: 10, slow: 0.5, color: '#cfe6f7' }] },
    ],
    look: L({ body: '#9aa4b2', belly: '#e0402f', accent: '#1b1b22', beak: '#1b1b22', tail: 'short', crest: 'comb', scale: 0.92 }),
  },
  {
    id: 'stork', name: 'Аист', title: 'Курьер особого назначения', kind: 'Птица', role: 'Боец',
    origin: 'Приносил детей, пока не выяснилось, что дети — это ответственность. Теперь приносит только клюв. Быстро и точно.',
    desc: 'Длинный клюв-копьё и подбрасывающий удар.',
    attackType: 'melee', hp: 125, speed: 10.6, dmg: 27, range: 3.0, attackCd: 0.66, armor: 1, radius: 0.95,
    stars: { power: 4, speed: 3, defense: 4, difficulty: 2 },
    abilities: [
      { id: 'spear', name: 'Клюв-копьё', desc: 'Укол на 7.5 м: 36 урона в узком конусе.', cd: 8, target: 'aim', effects: [{ t: 'cone', range: 7.5, angle: 0.3, dmg: 36, kb: 4, hits: 1, interval: 0, color: '#e0402f' }] },
      { id: 'lift', name: 'Подъём', desc: 'Удар с разбега: 18 урона и подброс на 12 м.', cd: 9, target: 'aim', effects: [{ t: 'dash', speed: 28, dur: 0.4, dmg: 18, kb: 12, color: '#ffffff' }] },
    ],
    look: L({ body: '#f4f6f8', belly: '#ffffff', accent: '#e0402f', beak: '#e0402f', tail: 'short', neck: 'long', legs: 'long', wing: 'big', scale: 1.2, shape: 'tall' }),
  },
  {
    id: 'kiwi', name: 'Киви', title: 'Ночной копатель', kind: 'Птица', role: 'Боец',
    origin: 'Не летает, не бегает быстро, зато нюхает как собака и копает как экскаватор. Единственная птица, которой нипочём метель: она просто зарывается.',
    desc: 'Копает землю и оставляет грязевые столбы.',
    attackType: 'melee', hp: 130, speed: 10, dmg: 23, range: 2.3, attackCd: 0.6, armor: 0.95, radius: 0.9,
    stars: { power: 3, speed: 3, defense: 4, difficulty: 2 },
    abilities: [
      { id: 'burrow', name: 'Нюхач', desc: 'Рывок под землёй: 24 урона и невидимость 0.4 сек.', cd: 9, target: 'aim', effects: [{ t: 'dash', speed: 26, dur: 0.5, dmg: 24, kb: 5, invis: 0.4, color: '#8a5a34' }] },
      { id: 'mudpillar', name: 'Земляной столб', desc: 'Столб грязи в точке: 14 урона/сек в течение 5 сек.', cd: 12, target: 'point', effects: [{ t: 'zone', dur: 5, radius: 6, dps: 14, color: '#7a5230' }] },
    ],
    look: L({ body: '#7a5230', belly: '#a8794f', accent: '#f2a03d', beak: '#f2a03d', tail: 'none', wing: 'tiny', eyeSize: 0.9, scale: 0.95, shape: 'long' }),
  },
  {
    id: 'phoenix', name: 'Феникс', title: 'Воскресший из лайков', kind: 'Птица', role: 'Стрелок',
    origin: 'Сгорел в одном вирусном ролике и возродился в следующем. Теперь сгорает и возрождается по расписанию — и каждый раз становится популярнее.',
    desc: 'Огненный вихрь и вторая жизнь.',
    attackType: 'ranged', hp: 120, speed: 11, dmg: 18, range: 12.5, attackCd: 0.55, armor: 1, radius: 0.95,
    stars: { power: 5, speed: 4, defense: 3, difficulty: 4 },
    abilities: [
      { id: 'firering', name: 'Огненный вихрь', desc: '1.2 сек пламени вокруг: 50 урона/сек.', cd: 11, target: 'self', effects: [{ t: 'spin', dur: 1.2, radius: 7, dps: 50, color: '#ff8a2c' }] },
      { id: 'rebirth', name: 'Возрождение', desc: 'Полное исцеление и 2 сек неуязвимости. Большая перезарядка.', cd: 30, target: 'self', effects: [{ t: 'buff', dur: 2, invuln: 2, heal: 9999 }] },
    ],
    look: L({ body: '#ff6b2c', belly: '#ffd23f', accent: '#ffe066', beak: '#ffe066', tail: 'long', crest: 'feather', wing: 'big', scale: 1.1, shape: 'tall' }),
  },
];

export const charById = (id: string) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

// ── карты (10 биомов) ─────────────────────────────────────────
export type ObstacleKind = 'tree' | 'pine' | 'palm' | 'rock' | 'crate' | 'hay' | 'crystal' | 'cactus' | 'pillar' | 'mushroom' | 'coral' | 'neon' | 'bone';
export type ZoneKind = 'mud' | 'water' | 'lava' | 'ice' | 'wind' | 'poison' | 'heal' | 'electric' | 'sand';

export interface Biome {
  ground: string;
  ground2: string;
  path: string;
  sky: string;
  horizon: string;
  fog: string;
  sun: string;
  sunIntensity: number;
  ambient: number;
  night: boolean;
  obstacle: ObstacleKind;
  obstacleColor: string;
  obstacleColor2: string;
  decor: ObstacleKind[];
  zone: ZoneKind;
  zoneColor: string;
}

export interface MapDef {
  id: string;
  name: string;
  desc: string;
  mechanic: ZoneKind | 'waves' | 'storm';
  mechanicName: string;
  mechanicDesc: string;
  biome: Biome;
  seed: number;
  size: number;
  jungleDensity: number;
  zoneCount: number;
}

export const MAPS: MapDef[] = [
  {
    id: 'farm', name: 'Ферма', desc: 'Утренний двор, стога и подозрительная тишина.',
    mechanic: 'mud', mechanicName: 'Грязевые лужи', mechanicDesc: 'Лужи грязи замедляют на 45%.',
    biome: { ground: '#6fae4f', ground2: '#5a9340', path: '#b89a62', sky: '#7fbde6', horizon: '#cfe9f5', fog: '#bcd9e8', sun: '#fff2d0', sunIntensity: 2.4, ambient: 0.7, night: false, obstacle: 'crate', obstacleColor: '#c9a26a', obstacleColor2: '#e0bd85', decor: ['tree', 'hay'], zone: 'mud', zoneColor: '#6b4a2a' },
    seed: 11, size: 56, jungleDensity: 1.0, zoneCount: 5,
  },
  {
    id: 'ice', name: 'Ледяное озеро', desc: 'Замёрзший каток посреди тайги.',
    mechanic: 'ice', mechanicName: 'Скользкий лёд', mechanicDesc: 'На льду заносит: разгон и повороты требуют навыка.',
    biome: { ground: '#dfeefa', ground2: '#c2dcee', path: '#b7d2e6', sky: '#b9dcf5', horizon: '#eef8ff', fog: '#dbeaf6', sun: '#ffffff', sunIntensity: 2.2, ambient: 0.9, night: false, obstacle: 'pine', obstacleColor: '#2f6b45', obstacleColor2: '#3d8256', decor: ['pine', 'rock', 'crystal'], zone: 'ice', zoneColor: '#bfe4ff' },
    seed: 23, size: 56, jungleDensity: 0.8, zoneCount: 5,
  },
  {
    id: 'junk', name: 'Свалка', desc: 'Контейнеры, покрышки и ветер, от которого летят перья.',
    mechanic: 'wind', mechanicName: 'Вентиляторы', mechanicDesc: 'Промышленные вентиляторы сдувают всех в потоке.',
    biome: { ground: '#7d8288', ground2: '#656a70', path: '#8f959c', sky: '#6b7684', horizon: '#9aa5b3', fog: '#8d97a5', sun: '#ffe9c4', sunIntensity: 1.8, ambient: 0.6, night: false, obstacle: 'crate', obstacleColor: '#3f6ea5', obstacleColor2: '#6fa8dc', decor: ['crate', 'rock', 'pillar'], zone: 'wind', zoneColor: '#bfe6ff' },
    seed: 37, size: 56, jungleDensity: 1.1, zoneCount: 4,
  },
  {
    id: 'beach', name: 'Пляж', desc: 'Песок, пальмы и океан, который что-то замышляет.',
    mechanic: 'waves', mechanicName: 'Прилив', mechanicDesc: 'Каждые 15 сек накатывает волна и сдувает всех к центру.',
    biome: { ground: '#efd9a3', ground2: '#e3c583', path: '#d8b771', sky: '#6fd0ea', horizon: '#d8f6fa', fog: '#cdeef4', sun: '#fff6dc', sunIntensity: 2.6, ambient: 0.8, night: false, obstacle: 'palm', obstacleColor: '#3aa85a', obstacleColor2: '#8a5a34', decor: ['palm', 'rock', 'coral'], zone: 'water', zoneColor: '#4aa8e8' },
    seed: 41, size: 56, jungleDensity: 0.7, zoneCount: 4,
  },
  {
    id: 'lava', name: 'Каньон', desc: 'Раскалённые камни и реки магмы между ними.',
    mechanic: 'lava', mechanicName: 'Лава', mechanicDesc: 'Лава жжёт: 14 урона в секунду.',
    biome: { ground: '#6b4a3f', ground2: '#54382f', path: '#8a6a52', sky: '#3a1f2b', horizon: '#a34a3f', fog: '#6b2d3a', sun: '#ffb27a', sunIntensity: 1.9, ambient: 0.5, night: true, obstacle: 'rock', obstacleColor: '#4a3428', obstacleColor2: '#8a6a52', decor: ['rock', 'bone', 'crystal'], zone: 'lava', zoneColor: '#ff6a1c' },
    seed: 53, size: 56, jungleDensity: 1.0, zoneCount: 5,
  },
  {
    id: 'forest', name: 'Лес', desc: 'Старый лес с светлячками и целебными родниками.',
    mechanic: 'heal', mechanicName: 'Родники', mechanicDesc: 'Светящиеся родники лечат 10 здоровья в секунду.',
    biome: { ground: '#4f8f4a', ground2: '#3f7a3a', path: '#8a7448', sky: '#5f9fd8', horizon: '#c8e6d8', fog: '#a8c8b8', sun: '#f0ffe0', sunIntensity: 2.0, ambient: 0.65, night: false, obstacle: 'tree', obstacleColor: '#3b6e35', obstacleColor2: '#6a4a2a', decor: ['tree', 'mushroom', 'rock'], zone: 'heal', zoneColor: '#7fffd4' },
    seed: 61, size: 56, jungleDensity: 1.4, zoneCount: 4,
  },
  {
    id: 'swamp', name: 'Болото', desc: 'Тёмная вода, камыши и очень неприятные лужи.',
    mechanic: 'poison', mechanicName: 'Ядовитые лужи', mechanicDesc: 'Яд наносит 8 урона в секунду и замедляет.',
    biome: { ground: '#5d6b3a', ground2: '#4a5630', path: '#7a7a4a', sky: '#7a8f6a', horizon: '#c2c9a8', fog: '#8f9a7a', sun: '#e8f0c8', sunIntensity: 1.6, ambient: 0.6, night: false, obstacle: 'mushroom', obstacleColor: '#8a6a9a', obstacleColor2: '#d8c8e8', decor: ['mushroom', 'tree', 'rock'], zone: 'poison', zoneColor: '#8ad44a' },
    seed: 71, size: 56, jungleDensity: 1.2, zoneCount: 5,
  },
  {
    id: 'desert', name: 'Пустыня', desc: 'Дюны, кости древних птиц и песчаные бури.',
    mechanic: 'sand', mechanicName: 'Песчаные бури', mechanicDesc: 'Потоки песка замедляют и толкают.',
    biome: { ground: '#e0c080', ground2: '#d1ac68', path: '#c49a58', sky: '#8fc5ea', horizon: '#f8e6c0', fog: '#e8d4a8', sun: '#fff8e0', sunIntensity: 2.8, ambient: 0.85, night: false, obstacle: 'cactus', obstacleColor: '#4a9a4a', obstacleColor2: '#e8d8a8', decor: ['cactus', 'bone', 'rock'], zone: 'sand', zoneColor: '#e8d090' },
    seed: 83, size: 56, jungleDensity: 0.8, zoneCount: 4,
  },
  {
    id: 'sky', name: 'Небесные острова', desc: 'Парящие острова над облаками и сильные потоки ветра.',
    mechanic: 'storm', mechanicName: 'Потоки ветра', mechanicDesc: 'Каждые 12 сек порыв ветра сдувает всех в случайную сторону.',
    biome: { ground: '#9fd0e8', ground2: '#8ac0dc', path: '#d8f0ff', sky: '#4aa0e0', horizon: '#d8f0ff', fog: '#c8e8ff', sun: '#ffffff', sunIntensity: 2.6, ambient: 1.0, night: false, obstacle: 'crystal', obstacleColor: '#ffffff', obstacleColor2: '#a8e0ff', decor: ['crystal', 'pillar', 'coral'], zone: 'wind', zoneColor: '#e8f6ff' },
    seed: 97, size: 56, jungleDensity: 0.9, zoneCount: 5,
  },
  {
    id: 'neon', name: 'Неон-город', desc: 'Ночной мегаполис, мокрый асфальт и электрические лужи.',
    mechanic: 'electric', mechanicName: 'Электрические лужи', mechanicDesc: 'Лужи бьют током: 10 урона в секунду и замедление.',
    biome: { ground: '#2a2d3a', ground2: '#1e2130', path: '#3a3f52', sky: '#1a1030', horizon: '#4a2a6a', fog: '#2a1f45', sun: '#c8a8ff', sunIntensity: 1.2, ambient: 0.5, night: true, obstacle: 'neon', obstacleColor: '#ff4fa0', obstacleColor2: '#4ff0ff', decor: ['neon', 'pillar', 'crate'], zone: 'electric', zoneColor: '#4ff0ff' },
    seed: 101, size: 56, jungleDensity: 1.0, zoneCount: 5,
  },
];
export const mapById = (id: string) => MAPS.find((m) => m.id === id) ?? MAPS[0];

// ── ранги ─────────────────────────────────────────────────────
export interface RankDef { id: string; name: string; min: number; color: string }
export const RANKS: RankDef[] = [
  { id: 'bronze', name: 'Бронза', min: 0, color: '#c8834f' },
  { id: 'silver', name: 'Серебро', min: 900, color: '#bcc9d8' },
  { id: 'gold', name: 'Золото', min: 1100, color: '#f5c542' },
  { id: 'platinum', name: 'Платина', min: 1300, color: '#7fe3d4' },
  { id: 'diamond', name: 'Алмаз', min: 1500, color: '#8fb8ff' },
  { id: 'legend', name: 'Легенда', min: 1700, color: '#ff7ab8' },
];
export const DIV_SIZE = 50;
export const START_RATING = 1000;
export function rankOf(rating: number) {
  let r = RANKS[0];
  for (const x of RANKS) if (rating >= x.min) r = x;
  return r;
}
export function rankInfo(rating: number) {
  const r = rankOf(rating);
  const next = RANKS[RANKS.indexOf(r) + 1];
  const isLegend = !next;
  const div = isLegend ? 1 : 4 - Math.min(3, Math.floor((rating - r.min) / DIV_SIZE));
  const roman = ['IV', 'III', 'II', 'I'];
  const label = isLegend ? r.name : `${r.name} ${roman[4 - div]}`;
  const from = isLegend ? r.min : r.min + (4 - div) * DIV_SIZE;
  const to = isLegend ? r.min + 400 : from + DIV_SIZE;
  const progress = Math.max(0, Math.min(1, (rating - from) / (to - from)));
  return { rank: r, label, progress, isLegend, next };
}

// ── имена ботов ───────────────────────────────────────────────
export const BOT_NAMES = [
  'Пельмень', 'Кот_Бегемот', 'xX_Клюв_Xx', 'Гоша_Кря', 'Сырок', 'Тапок', 'Батон228', 'ПернатыйБосс',
  'Курочка_Ряба', 'Вжух', 'Капибара_Ксю', 'Няшка', 'Шушпанчик', 'Дядя_Вова', 'Пикачу', 'Булочка',
  'Крабик', 'Злой_Гусь', 'Чебурек', 'Сова_Учёная', 'Молния', 'Пончик', 'Квак_Мастер', 'Лис_Алиса',
  'Барсик', 'Ёж_Колючий', 'Игорь_2007', 'Утка_Норрис', 'Ворона_Карл', 'Тигр_Тима', 'Кекс', 'Перец',
  'Дракончик', 'Сырник', 'Мандарин', 'Плюшка', 'Шмель', 'Кабанчик', 'Филин_Филя', 'Жаба_Ква',
  'Гусь_Хулиган', 'Попугай_Кеша', 'Снегирь', 'Цыпа', 'Индюк', 'Агент_Пингвин', 'Феникс_Про', 'Павлин_Кинг',
];
export const BOT_TAGS = ['', '', '', '[клан Клюв]', '[Бульки]', '[Пик-Пик]', '[Абоба]', '[Перья]', '[Топ-500]'];
