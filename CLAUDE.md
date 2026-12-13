# Willy's Defense Adventures

Мобільна 2.5D веб-гра про зомбі (PWA на головному екрані телефона). Спілкуємося українською.

- Гру генеруємо й розвиваємо скілом **ref2game** (`.claude/skills/ref2game/`, виклик `/ref2game`).
  Профіль нашої гри — `.claude/skills/ref2game/references/willy.md`: дизайн, баланс, керування, база, PWA.
  Якщо змінюється ідея чи баланс — спершу правимо `willy.md`, потім код.
- Проєкт гри — тека `game/` (створюється `setup.sh game --genre top`). Джерела правди: `game/art/gen/*.png` (арт)
  і `game/live/*.js` (код). Похідні `game/live/assets/` перегенеровуються `prep.py`.
- Збірка для телефона: `cd game && python3 ../.claude/skills/ref2game/scripts/pack.py --name willys-defense` →
  `game/dist/willys-defense/game/` (статичний сайт з manifest, іконками й офлайн service worker).

## Інші скіли (studioigor, MIT)

- **studioigor** (`.claude/skills/studioigor/`, `/studioigor`) — покроковий процес розробки гри з агентами: ідея, стиль,
  механіки по одній, плейтести, полірування, реліз; шар гейм-дизайнера. Для нашої гри — як **методика** (плейтести,
  «чи це весело?», рішення користувача). Код і арт усе одно робимо через ref2game і `willy.md`; не заводимо інший рушій чи стек.
- **3d-animator** (`.claude/skills/3d-animator/`) — анімація персонажів у 3D (Blender, mocap, ріги, ліпсинк). Наша гра 2.5D
  з вирізними 2D-рігами, тож звідси беремо **принципи** (вага, удари, телеграфи атак, ноги без ковзання — `references/performance.md`,
  `locomotion.md`, `procedural.md`), а не Blender-пайплайн.
