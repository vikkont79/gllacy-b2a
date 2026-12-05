# Spec — Gllacy B2A

## Мета

- Статус: `draft`
- Область: текущая вертикаль **v4 — Оформление и заказ**.
- Источники: `docs/roadmap.md`, `docs/decisions.md`, текущий код корзины.
- Правило: spec фиксирует целевое поведение/контракты. Реализованное вне v4 здесь не детализируется. Расхождения при реализации фиксируются в `docs/decisions.md` с пометкой `Изменено относительно spec: ...`.

## Границы v4

### Входит

- Таблицы `orders`, `order_items` + миграция Drizzle/Turso.
- Checkout в модалке на `/cart`.
- Создание заказа Server Action: валидация, идемпотентность, snapshot корзины, транзакция БД, очистка перенесённых товаров из Redis.
- Страница-заглушка `/order/[id]/pay`.
- Статусы/поля, совместимые с v5 (ЮKassa), без реализации оплаты.

### Не входит (v5+)

- Создание платежа ЮKassa, redirect на `confirmation_url`, webhook, идемпотентность webhook.
- Смена статуса по оплате, PDF-накладная, R2, письма, QStash.
- Проверка остатков, доставка, производство, личный кабинет заказов.

## Контракты, зафиксированные сейчас (v4 + задел v5)

### Денежные единицы и количество

- `products.price`, `CartItem.price`, `order_items.price`, `orders.total_amount`, `order_items.line_total` — **integer, копейки**.
- `order_items.price` — копейки за килограмм.
- `order_items.quantity` — килограммы, integer, диапазон 1..99 (`CART_MIN_KG..CART_MAX_KG`).
- `order_items.line_total = price * quantity`.
- `orders.total_amount = sum(line_total)` по позициям, перенесённым в заказ (только `isAvailable: true` на момент создания). Инвариант проверяется в Server Action/тесте.

### Заказ (`orders`)

- `id`: UUID, не `autoIncrement`. Генерируется на уровне приложения (`crypto.randomUUID()`), не DB-default (в libSQL его нет). URL заказа не перебираемый; id — идентификатор, не механизм доступа.
- `status`: `text` + CHECK (`pending | paid | canceled`), not null, default `pending`.
  - v4 выставляет только `pending`.
  - `paid`/`canceled` зарезервированы для v5; синхронизированы по смыслу со статусами ЮKassa (`succeeded` → `paid`, `canceled` → `canceled`).
- `user_id`: `text`, nullable, FK на `user.id`, `ON DELETE SET NULL`. Заполняется при наличии сессии, иначе `null`.
- `guest_cart_id`: `text`, nullable. Сохраняется raw `guestId` из cookie `cart_id` (UUID, не полный Redis key, без префикса `gllacy:cart:guest:`). Для гостя — сохраняем; для авторизованного — `null`.
- `idempotency_key`: `text`, not null, unique. Клиент генерирует UUID v4 на попытку оформления и отправляет в Server Action. Сервер валидирует формат UUID v4.
- Контакты из формы: `email` (text, not null), `phone` (text, not null, нормализованный `+7XXXXXXXXXX`), `address` (text, not null).
- `total_amount`: integer, not null (копейки).
- `currency`: text, not null, default `'RUB'`.
- `created_at`, `updated_at`: not null. `updated_at` обновляется на уровне приложения/SQL при update (SQLite не автообновляет).

### Позиции заказа (`order_items`)

- `id`: integer PK autoincrement (внутренний ключ строки).
- `order_id`: UUID/text FK -> `orders.id`, `ON DELETE CASCADE`, not null, индекс.
- Snapshot на момент заказа, источник — серверный `getCart()` после фильтра `isAvailable: true`, не данные формы.
- Поля snapshot: `product_id` (integer, not null), `slug` (text, not null), `name` (text, not null), `price` (integer, not null, копейки/кг), `quantity` (integer, not null, кг), `line_total` (integer, not null, копейки).
- В `order_items` попадают только доступные товары. Недоступные остаются в корзине.

### Индексы/ограничения

- `orders.idempotency_key` — unique.
- `orders.user_id` — индекс.
- `order_items.order_id` — индекс.

### Задел под ЮKassa (v5, решение принято сейчас)

- В `orders` предусмотреть nullable поля для платежа (контракт зафиксирован сейчас, реализация — v5):
  - `payment_id`: `text`, nullable — id платежа ЮKassa.
  - `payment_provider`: `text`, nullable, CHECK `payment_provider is null or payment_provider in ('yookassa')`.
  - `payment_status`: `text`, nullable, CHECK `payment_status is null or payment_status in ('pending', 'waiting_for_capture', 'succeeded', 'canceled')` — сырой статус ЮKassa.
  - `paid_at`: `timestamp`, nullable.
- Создание платежа в v5: Server Action на сервере, `POST https://api.yookassa.ru/v3/payments`, `Idempotence-Key` — отдельный ключ платежа (не путать с `orders.idempotency_key` создания заказа), `capture: true`, `confirmation.type = redirect`, `return_url` ведёт на flow заказа.
- Истина статуса — webhook + проверка объекта через GET API; клиентский редирект не подтверждает оплату.
- Webhook v5: как минимум `payment.succeeded` и `payment.canceled`; `payment.waiting_for_capture` учитывать в маппинге, но при `capture:true` штатно не ждать. Обработчик идемпотентен.
- Маппинг статусов v5: YooKassa `succeeded` -> `orders.status = paid`; YooKassa `canceled` -> `orders.status = canceled`; промежуточные (`pending`, `waiting_for_capture`) -> заказ остаётся `pending`, детализация в `payment_status`.

## UX-поток v4

### Точка входа

- `/cart`, компонент `CartView`: кнопка «Оформить» открывает `<dialog>` через `command="show-modal"`/invoker.
- Кнопка disabled, если корзина пуста или `items.every(i => !i.isAvailable)`.
- Фон инертен нативным dialog; логин в хедере недоступен во время оформления. Esc не перехватываем.

### Модалка checkout

Три блока:

1. **Предупреждение о недоступных товарах**: если есть `isAvailable: false`, показать `Товар X недоступен и не будет включён в заказ`.
2. **Снапшот доступных товаров, read-only**: визуальная часть формы, без полей ввода; сервер всё равно пересчитывает из `getCart()`.
3. **Поля формы**: `email`, `phone`, `address`. Редактирование строк/количества — только в `/cart`.

### Черновик

- localStorage ключ фиксируется в реализации (один на checkout).
- Сохранять email, phone, ddress, idempotencyKey попытки.
- Сохранение: на change/input с debounce (300–500ms) и дополнительно при close/toggle dialog.
- Восстанавливать при открытии модалки. Не терять при переключении вкладок/F5.
- Очищать после успешного создания заказа. При ошибке создания — не очищать.
- idempotencyKey генерируется на уровне приложения (crypto.randomUUID()), не на DB-default: создаётся при открытии checkout-модалки, если в черновике ещё нет ключа; сохраняется в черновике до успеха. После успешного создания заказа и очистки черновика следующая попытка получает новый ключ.
- При успехе/очистке черновика: сначала clearTimeout debounce-таймера, затем удаление из localStorage; то же в unmount cleanup. Это предотвращает «воскрешение» черновика отложенной записью.
- Черновик может содержать PII (email/phone/address) в localStorage — осознанный компромисс v4; не синхронизировать между вкладками.

### Префилл

- При наличии сессии Better Auth предзаполнить `email` из сессии, поле редактируемое.
- Телефон/адрес не префиллить.

### Pending/закрытие

- Во время pending submit: useTransition/pending state + inert/disabled UI блокируют повторный submit в текущей вкладке.
- Модалка защищает только свою вкладку; мультивкладочность checkout — известное ограничение v4.
- Если dialog закрыт (Esc/внешнее закрытие), а запрос ещё в полёте: ответ обрабатывается по завершении; при успехе всё равно очистить черновик, 
otifyCartChanged, 
outer.push('/order/[id]/pay'), показать тост. При ошибке — черновик сохраняется, ошибка доступна при следующем открытии/через тост (конкретный UX уточняется в реализации).

## Валидация

### Клиент

- Базовая UX-валидация допустима, но не авторитетна.

### Сервер (zod, источник истины)

- `email`: `trim`, lower-case, валидный email, max 254.
- `phone`: РФ, нормализация в `+7XXXXXXXXXX`; принимаем `8XXXXXXXXXX`, `7XXXXXXXXXX`, `+7XXXXXXXXXX` с допустимыми разделителями; после нормализации 12 символов (`+7` + 10 цифр).
- `address`: обязательный, `trim`, min 10, max 500.
- `idempotencyKey`: обязательный, валидный UUID v4.
- Нет доступных позиций после фильтрации — ошибка.

## Server Action создания заказа

### Вход

- Данные формы + `idempotencyKey`.

### Алгоритм

1. **Валидация формы и idempotencyKey** (UUID v4).
2. **Проверка идемпотентности до чтения корзины**: найти заказ по idempotency_key. Если найден и владелец совпадает (user_id для auth, иначе guest_cart_id) — вернуть { success: true, orderId }. Если найден, но владелец не совпадает — вернуть { success: false, code: 'IDEMPOTENCY_CONFLICT', error }; клиент генерирует новый idempotencyKey, обновляет черновик и повторяет submit. Это предотвращает утечку чужого orderId.
3. **getCart()**. Если {success:false} — вернуть { success: false, code: 'CART_UNAVAILABLE', error }.
4. Отфильтровать vailableItems = items.filter(i => i.isAvailable). Если пусто — вернуть { success: false, code: 'NO_AVAILABLE_ITEMS', error }.
5. **Транзакция Turso**: создать orders (status=pending, 	otal_amount=sum(line_total), contacts, user_id/guest_cart_id/idempotency_key, currency='RUB') + order_items snapshot.
   - При нарушении unique idempotency_key (гонка параллельных запросов) транзакция откатывается. После отката, вне незавершённой транзакции, прочитать существующий заказ по ключу; при совпадении владельца вернуть его orderId, иначе вернуть IDEMPOTENCY_CONFLICT.
6. **После commit**: hdel из Redis только перенесённые productId; прочитать фактический hlen после попытки cleanup. Если хеш пуст — del ключа. Ошибку Redis логировать, не откатывать заказ.
7. Вернуть { success: true, orderId }. Клиент обновляет cart badge через 
otifyCartChanged count, полученный из фактического состояния после cleanup (не оптимистично уменьшенный).

### Инварианты

- `total_amount === sum(order_items.line_total)`.
- В `order_items` нет недоступных/удалённых на момент snapshot позиций.
- Повторный запрос с тем же `idempotencyKey` и тем же владельцем не создаёт второй заказ.

### Ошибки

- Контракт: { success: false, error, code, fieldErrors? }.
- Коды: VALIDATION | IDEMPOTENCY_CONFLICT | NO_AVAILABLE_ITEMS | CART_UNAVAILABLE | INTERNAL.
- IDEMPOTENCY_CONFLICT: клиент генерирует новый idempotencyKey (crypto.randomUUID()), перезаписывает его в черновике и не показывает технические детали; повторный submit использует новый ключ.
- Модалка остаётся открытой, pending сбрасывается, черновик сохраняется.
- Технические детали не показывать пользователю; логировать на сервере.

## Успех создания заказа

- Очистить черновик checkout (включая `idempotencyKey`).
- Обновить cart badge/count: `notifyCartChanged` с актуальным count после `hdel`/revalidation.
- Показать тост: `Заказ создан, переходим к оплате`.
- `router.push('/order/[id]/pay')`.

## `/order/[id]/pay` (v4 заглушка)

- Путь: `src/app/order/[id]/pay/page.tsx`, финальный URL `/order/[id]/pay` (в v5 не меняется).
- v4: заглушка статуса/оплаты, без ЮKassa.
- `metadata.robots = { index: false, follow: false }`; при необходимости добавить `disallow` в `robots.txt`.
- Доступ по UUID в v4 (отдельный токен доступа не вводим); компромисс зафиксирован, пересмотреть в v5/v7.
- На заглушке **не рендерить PII** (email/phone/address), даже если заказ найден.
- 404/invalid id — `notFound()`.

## Очистка корзины

- Удалять только перенесённые товары: hdel key <productId...>.
- Недоступные товары остаются в корзине.
- После hdel читать фактический hlen; если hlen == 0 — del key.
- Выполнять после успешного commit заказа.
- Если Redis cleanup упал: заказ не откатывается, ошибка логируется. Возможен редкий повторный checkout теми же позициями с новым idempotencyKey — учесть в v5/idempotency-политике.
- Известное ограничение v4 (мультивкладочность): hdel удаляет поле целиком; если в другой вкладке количество изменилось между getCart() и cleanup, будет удалена текущая позиция.

## Безопасность и наблюдаемость

- Не доверять данным формы для снапшота/цен/доступности.
- Логировать ошибки создания заказа, Redis cleanup, idempotency-конфликты.
- Не включать PII в клиентские ошибки и логи, где это не требуется; не рендерить PII на `/order/[id]/pay`.
- `idempotencyKey` валидируется на сервере; owner-check предотвращает выдачу чужого `orderId`.

## Критерии готовности v4

- Миграция создаёт `orders` и `order_items` с нужными индексами/unique/CHECK/FK.
- Гость и авторизованный могут создать заказ из `/cart`.
- Недоступные товары не попадают в `order_items`, остаются в Redis корзине, пользователь видит предупреждение.
- Двойной submit и сетевой ретрай с тем же `idempotencyKey` не создают два заказа; идемпотентный повтор работает даже при пустой корзине.
- После успеха: черновик очищен, тост показан, редирект на `/order/[id]/pay`.
- `/order/[id]/pay` не индексируется и не показывает PII.
- `pnpm lint`, `pnpm tsc --noEmit`, `pnpm test` проходят.
- Тесты покрывают: idempotency check до проверки пустой корзины, owner-mismatch → `IDEMPOTENCY_CONFLICT`, unique-violation гонка, `total_amount === sum(line_total)`, нормализацию телефона, очистку/отмену debounce-таймера черновика при success.

## Принятые решения

- Единица `price/total/line_total`: integer **копейки**; `price` — копейки/кг, `quantity` — кг (целое), `line_total = price * quantity`.
- Путь заглушки: `src/app/order/[id]/pay/page.tsx`.
- `order_number` в v4 не добавляем; UUID в UI не показываем.
- Идемпотентность: global unique `idempotency_key` + owner-check (`user_id`/`guest_cart_id`) + обработка unique violation при гонке.
- Черновик: `localStorage`, сохранение на change (debounce) + close/toggle, восстановление на открытии.
- `guest_cart_id`: raw `guestId` из cookie `cart_id`; у авторизованного `null`.
- `orders.user_id`: FK `ON DELETE SET NULL`.
