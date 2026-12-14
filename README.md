# Willy's Defense Adventures

Zombie defense game for mobile — мобільна 2.5D веб-гра: Віллі з тваринкою-компаньйоном зачищає великі локації від
зомбі (керування як в Archero), збирає лут, покращує базу, екіп і зброю, а база приносить пасивний дохід.

- **Концепт гри:** [docs/CONCEPT.md](docs/CONCEPT.md) — що це за гра, цикл «рейд → ферма-сховище», сезон 1 і безкінечна гра.
- **План розробки:** [docs/ROADMAP.md](docs/ROADMAP.md) — що зроблено, етапи Е2–Е7, реліз, відкриті питання.
- **Грати:** https://ddimacherkasov-hub.github.io/willys-defense-adventures/

## Як ми її робимо

Гра генерується скілом [ref2game](https://github.com/studioigor/ref2game) (MIT), встановленим у
`.claude/skills/ref2game/` і підлаштованим під нас:

- `references/willy.md` — дизайн-документ гри (баланс зомбі, локації, лут, база, збереження, вимоги до телефона);
- горизонтальний екран, плаваючий сенсорний джойстик і тап у шаблоні сторінки;
- PWA: manifest, іконки (`scripts/pwa.py`), офлайн service worker у збірці (`pack.py`);
- використання вже встановленого Playwright у хмарних сесіях Claude Code.

У Claude Code: `/ref2game` (можна прикріпити свій арт-референс; без нього скіл згенерує key art сам).

## Поставити на телефон

Після публікації зібраної `game/` на HTTPS (наприклад, GitHub Pages):
Android Chrome → «Встановити додаток»; iPhone Safari → «Поділитися» → «На початковий екран».
