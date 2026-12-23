# Глейси (gllacy-b2a)

Магазин мороженого собственного производства под заказ.
Учебно-боевой проект, который становится реальным инструментом продажи:
витрина → корзина → заказ без регистрации → оплата → обработка в админке.

Производство под заказ — без остатков и резервов. Данные структурированы
для поисковых агентов (b2a).

Основан на учебном проекте «Глейси» от HTML Academy — взят как стартовый
референс для текстов и структуры страниц. Приложение переписано на React и
Next.js, значения макета собраны в дизайн-систему. Схема данных и слой для
агентов (b2a) сделаны с нуля.

В перспективе становится основой для масштабирования.

## Стек

Next.js 16 (App Router, `src/`) · TypeScript (strict) · CSS-модули + токены в `:root`
Turso (libSQL) + Drizzle ORM · Upstash Redis/QStash · Better Auth · zod · pnpm
ЮKassa · Resend · `@react-pdf/renderer`

## Быстрый старт

1. `pnpm install`
2. Скопировать `.env.example` → `.env` и заполнить:
   - Turso: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`
   - Upstash Redis: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (обязательны)
   - авторизация: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
   - по желанию: `RESEND_API_KEY` (без него письма печатаются в консоль), `VK_ID` и `VK_SECRET`
   - для оплаты и уведомлений: `YOOKASSA_SHOP_ID`, `YOOKASSA_SECRET_KEY`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `ORDER_ADMIN_EMAIL` (и опционально `QSTASH_URL` региона)
3. `pnpm db:migrate`
4. `pnpm dev`

Пока у Resend нет своего домена, отправитель `onboarding@resend.dev` доставляет
письма только на разрешённый адрес владельца аккаунта; тестовая оплата ЮKassa
проходит на тестовом магазине.

## Команды

| Команда | Действие |
|---|---|
| `pnpm dev` | dev-сервер |
| `pnpm build` | прод-сборка |
| `pnpm lint` | eslint |
| `pnpm tsc --noEmit` | проверка типов |
| `pnpm test` | юнит-тесты (vitest) |
| `pnpm db:generate` | генерация миграции из схемы |
| `pnpm db:migrate` | накатить миграции |

## Документация

- `docs/roadmap.md` — цели, принципы, вертикали
- `docs/spec.md` — целевое поведение и контракты текущей вертикали
- `docs/decisions.md` — решения: выборы, trade-offs, отклонения от spec
- `AGENTS.md` — правила разработки и структура проекта

## Деплой

Прод на Vercel: preview-деплой на каждый пуш, прод — по мёрджу в основную ветку.

Параллельно проект собирается на Layero (российский хостинг) из того же
репозитория: пуш в ветку даёт превью, основная ветка — прод-адрес.
