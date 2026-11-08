# Odklik

Веб-приложение (PWA) для ежедневной работы небольших кафе, ресторанов и кондитерских с командой из 5–15 человек:
задачи и чек-листы, смены и их передача, обучение сотрудников, сообщения о неисправностях, гигиенические журналы
и AI-помощник для первоначальной настройки. Интерфейс на словацком языке.

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router, PWA (vite-plugin-pwa)
- **Backend:** Supabase (PostgreSQL + RLS, Auth, Storage, Realtime, Edge Functions, pg_cron)
- **AI:** Edge Function `ai-setup`, провайдер настраивается (Anthropic Claude или любой OpenAI-совместимый API)

Подробно об устройстве: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Как запускать одним кликом и как передавать продукт клиентам: [docs/DELIVERY.md](docs/DELIVERY.md).

## Быстрый старт

Двойной клик по **`Odklik.cmd`**: поднимаются база, AI-функция и приложение, затем открывается браузер
(http://localhost:4173). Остановка — **`Odklik-zastavit.cmd`**. Нужны Node.js 20+ и Docker Desktop.

Для клиентов: облачное развёртывание `scripts\deploy.ps1` (см. [docs/DELIVERY.md](docs/DELIVERY.md)).

---

## 1. Локальный запуск

Требования: Node.js 20+, Docker Desktop (для локального Supabase).

```bash
npm install
```

```bash
npx supabase start
```

Команда поднимет Postgres, Auth, Storage, Realtime и применит все миграции из `supabase/migrations`.
В конце она выведет `API_URL` и `ANON_KEY`. Скопируйте их в `.env.local`:

```bash
cp .env.example .env.local
```

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_ANON_KEY=<ANON_KEY из вывода supabase start>
SUPABASE_SERVICE_ROLE_KEY=        # не обязательно, для фронтенда не используется
```

Запуск Edge Functions (AI-настройка) — в отдельном терминале:

```bash
npx supabase functions serve
```

Запуск фронтенда:

```bash
npm run dev
```

Откройте http://localhost:5173, зарегистрируйтесь и создайте заведение.

> Локально подтверждение e-mail отключено (`supabase/config.toml` → `enable_confirmations = false`).
> Чтобы проверить работу нескольких пользователей в одном браузере, откройте второй профиль браузера
> или другой origin, например `http://telefon.localhost:5173`: у него отдельное хранилище сессии.

### Полезные команды

| Команда | Что делает |
|---|---|
| `npm run dev` | dev-сервер Vite |
| `npm run build` | проверка типов + production-сборка в `dist/` |
| `npm run typecheck` | только TypeScript |
| `npm test` | unit-тесты (логика, схемы, утилиты) |
| `npm run test:integration` | интеграционные тесты против локального Supabase (нужен `supabase start`) |
| `npm run db:reset` | пересоздать локальную БД из миграций |
| `npm run db:types` | перегенерировать `src/lib/database.types.ts` после изменения схемы |

---

## 2. Настройка AI

AI нужен только для функции «AI nastavenie». Без него приложение полностью работает: владелец выбирает готовый
шаблон (кафе / ресторан / кондитерская) и редактирует его в том же редакторе.

Ключ хранится **только на сервере** (в секретах Edge Function) и никогда не попадает в браузер.

Локально создайте `supabase/functions/.env` (файл в `.gitignore`):

```
AI_PROVIDER=anthropic
AI_API_KEY=sk-ant-...
AI_MODEL=claude-opus-5-5
```

и перезапустите `npx supabase functions serve --env-file supabase/functions/.env`.

| Переменная | Значения |
|---|---|
| `AI_PROVIDER` | `anthropic` (по умолчанию) или `openai` — любой OpenAI-совместимый API |
| `AI_API_KEY` | ключ провайдера |
| `AI_MODEL` | по умолчанию `claude-opus-5-5`; для снижения стоимости можно указать `claude-sonnet-5-5` или `claude-haiku-5-5` |
| `AI_BASE_URL` | только для `openai`: адрес совместимого API |

Как это работает:
1. Edge Function проверяет JWT и то, что пользователь — **владелец** заведения.
2. Модель получает описание заведения и JSON Schema. Ответ (структурированный JSON) проверяется Zod-схемой
   `supabase/functions/_shared/setupSchema.ts` — той же, что использует фронтенд.
3. Результат сохраняется как **черновик** (`setup_proposals.status = 'draft'`). Ничего не применяется автоматически.
4. Владелец редактирует предложение и подтверждает его. RPC `apply_setup_proposal` создаёт всё в одной транзакции.
5. Предложенные гигиенические журналы по умолчанию **не отмечены**, сопровождаются предупреждением и создаются как
   «неутверждённые» (`verified = false`). Утвердить форму может только владелец.

Ограничение частоты: 10 AI-запросов в час на заведение. Для Anthropic включён серверный fallback при отказе модели
(`fallbacks: "default"`).

---

## 3. Настройка Supabase (production)

1. Создайте проект на https://supabase.com (регион EU, например Frankfurt).
2. Подключите CLI и примените миграции:
   ```bash
   npx supabase login
   ```
   ```bash
   npx supabase link --project-ref <project-ref>
   ```
   ```bash
   npx supabase db push
   ```
3. **pg_cron:** Dashboard → Database → Extensions → включите `pg_cron`, затем повторно выполните последний блок
   миграции `20261108000006_storage_realtime_cron.sql` (`do $$ … cron.schedule …`) в SQL Editor.
   Без pg_cron задачи всё равно создаются при открытии приложения (`ensure_today`), но напоминания
   «скоро срок» и «просрочено» будут приходить только при активности пользователей.
4. **Auth → URL Configuration:** `Site URL` = адрес на Vercel, в `Redirect URLs` добавьте `https://<домен>/**`.
5. **Auth → Providers → Email:** включите *Confirm email*. Настройте собственный SMTP (Auth → SMTP),
   встроенный почтовый сервис Supabase предназначен только для тестов.
6. Edge Function и её секреты:
   ```bash
   npx supabase functions deploy ai-setup
   ```
   ```bash
   npx supabase secrets set AI_PROVIDER=anthropic AI_API_KEY=sk-ant-... AI_MODEL=claude-opus-5-5
   ```
7. Storage-бакет `photos` (приватный, до 5 МБ, только изображения) и Realtime-публикация создаются миграциями.

---

## 4. Развёртывание frontend (Vercel)

1. Импортируйте репозиторий в Vercel. Framework preset: **Vite**, build command `npm run build`, output `dist`.
2. Environment Variables (Production и Preview):
   - `VITE_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = anon / publishable key проекта
3. `vercel.json` уже содержит SPA-rewrite и заголовки безопасности.
4. После деплоя добавьте домен в Supabase Auth → Redirect URLs (см. выше).

Никогда не добавляйте `service_role` ключ или AI-ключ в переменные Vercel с префиксом `VITE_`: они попадут в браузер.

---

## 5. Тесты

- `src/logic.test.ts`: назначение задач (зеркало SQL-функции), вычисление просрочки, валидация AI/шаблонов,
  экранирование CSV (защита от formula injection), безопасные редиректы, часовые пояса.
- `tests/integration/scenario.test.ts`: полный сценарий против реальной БД. Регистрация, создание заведения,
  применение настроек, приглашение трёх человек, изоляция между заведениями, выполнение задачи двумя запросами
  одновременно, подтверждение менеджером, обязательное фото, передача и приём смены, история, сообщение о
  неисправности, сохранность данных после повторного входа, журналы, замены, обучение, удаление аккаунта.
- `tests/integration/storage.test.ts`: приватность фото между заведениями.

```bash
npx supabase start
```

```bash
npm test && npm run test:integration
```

---

## 6. Структура проекта

```
supabase/
  migrations/           SQL: таблицы, RLS, RPC-функции, триггеры, storage, realtime, cron
  functions/ai-setup/   Edge Function для AI-настройки
  functions/_shared/    Zod-схема предложения (общая для браузера и Deno)
src/
  app/                  auth, текущее заведение + realtime, оболочка, роутер
  components/           UI-компоненты, фото
  features/<раздел>/    страницы: tasks, checklists, dashboard, handover, shifts, staff, training, issues, logs, setup, settings
  i18n/                 словарь sk.ts (структура для будущих языков)
  lib/                  supabase-клиент, сгенерированные типы, ошибки, CSV, фото, форматирование
tests/integration/      сценарные тесты против реальной БД
docs/ARCHITECTURE.md    архитектура и безопасность
```

## 7. Известные ограничения MVP

- Уведомления только внутри приложения. Таблица `push_subscriptions` и единая точка `notify()` подготовлены для web push.
- Офлайн-режим не реализован: PWA кэширует только оболочку приложения, данные всегда берутся с сервера.
- Только словацкий язык. Новые языки добавляются файлом-словарём того же формата, что `src/i18n/sk.ts`.
- Замены сотрудников упрощены, учёта рабочего времени нет.
- Приложение не гарантирует соответствия HACCP и законодательству: формы журналов и лимиты утверждает владелец
  или ответственный специалист.
