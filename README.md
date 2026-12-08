# КТ 6 · Редакционный блог
Backend на Express и Prisma. Авторы ведут публикации, редакторы модерируют материалы и каталог тегов. У публикации один автор и несколько тегов. Сессии привязаны к пользователям.

## Запуск
Скопируйте `.env.example` в `.env`. Для JWT_SECRET и POSTGRES_PASSWORD сгенерируйте два отдельных значения командой `node -p "require('crypto').randomBytes(32).toString('hex')"`.

`docker compose up --build` запускает API, PostgreSQL и Redis. Миграции применяются при старте приложения. Данные сохраняются в именованных томах. Базовый адрес — http://localhost:3000, документация — http://localhost:3000/api/docs. Для локального HTTP оставьте COOKIE_SECURE=false, при публикации по HTTPS установите true. Redis хранит счётчик попыток входа, локальный режим без REDIS_URL использует память процесса.

Для разработки с SQLite установите Node.js 22+, выполните `npm ci`, `npm run db:setup` и `npm start`. SQLite и PostgreSQL имеют отдельные миграции в Prisma. Тесты запускаются командой `npm test` с отдельной временной SQLite-базой. GitHub Actions также проверяет миграции и HTTP-запросы на PostgreSQL через Docker Compose.

## HTTP API
| Метод и путь | Назначение |
| --- | --- |
| GET /health | Проверить доступность |
| POST /auth/register | Регистрация с name, email и password |
| POST /auth/login | Получить короткий accessToken и httpOnly refresh cookie |
| POST /auth/refresh, POST /auth/logout | Обновить токен или закрыть сессию |
| GET /auth/me | Данные текущего пользователя |
| GET, POST /api/posts | Список публикаций или создание |
| GET, PATCH, DELETE /api/posts/:id | Чтение, изменение и удаление публикации |
| GET, POST /api/tags | Каталог тегов или создание |
| GET, PATCH, DELETE /api/tags/:id | Чтение, переименование и удаление тега |
| GET /api/users, GET /api/users/:id | Каталог авторов и профиль с публикациями |
| PATCH /admin/users/:id/role | Назначить роль |
| GET /api/docs, GET /api/docs/openapi.json | Swagger UI и спецификация |

После логина передавайте `Authorization: Bearer <accessToken>`. Списки принимают page, limit и search, публикации также принимают published и authorId. Ответ списка содержит data и meta. Ошибки возвращаются в поле error. Пользователь редактирует свои записи, MODERATOR и ADMIN могут менять любые записи и управлять каталогом тегов. Первый ADMIN назначается оператором базы после регистрации. Из API роль назначает только ADMIN.

## Чат
Клиент Socket.IO передаёт JWT в auth.token. Событие users:online возвращает список при подключении, user:online и user:offline отражают изменение статуса. В общий чат клиент отправляет строку через message:send и получает message:new. Для комнаты используются room:join, room:leave и room:message с объектом { room, text }.

## Публикация
В репозитории есть Render Blueprint (`render.yaml`) для Docker-сервиса и PostgreSQL. Render передаёт строку подключения и генерирует ключ JWT. Маршрут для проверки доступности — /health.
