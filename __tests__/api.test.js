const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const request = require('supertest');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-test-'));
fs.closeSync(fs.openSync(path.join(folder, 'test.db'), 'a'));
process.env.DATABASE_URL = 'file:' + path.join(folder, 'test.db').replaceAll('\\', '/');
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
const app = require('../src/app');
const db = require('../src/db');
const { accessToken, identify } = require('../src/auth');
const user = { name: 'Ира', email: 'ira@example.com', password: 'local-test-password' };
const login = () => request(app).post('/auth/login').send({ email: user.email, password: user.password });
let author, token, other, cookie, post;
beforeAll(async () => {
  execFileSync(process.execPath, [require.resolve('prisma'), 'db', 'push', '--skip-generate'], { env: process.env });
  const member = await db.user.create({ data: { name: 'Лев', email: 'lev@example.com' } });
  other = accessToken(member);
}, 60000);
afterAll(async () => { await db.$disconnect(); fs.rmSync(folder, { recursive: true, force: true }); });
test('регистрация хеширует пароль', async () => {
  const res = await request(app).post('/auth/register').send(user).expect(201);
  author = res.body;
  expect(author.passwordHash).toBeUndefined();
  expect((await db.user.findUnique({ where: { id: author.id } })).passwordHash).toMatch(/^\$2/);
});
test('повторный email', () => request(app).post('/auth/register').send(user).expect(409));
test('вход выдаёт токен и cookie', async () => {
  const res = await login().expect(200);
  token = res.body.accessToken;
  cookie = res.headers['set-cookie'][0].split(';')[0];
  expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
});
test('неверный пароль', () => request(app).post('/auth/login').send({ email: user.email, password: 'incorrect' }).expect(401));
test('профиль без токена', () => request(app).get('/auth/me').expect(401));
test('профиль с токеном', () => request(app).get('/auth/me').auth(token, { type: 'bearer' }).expect(200, author));
test('автор создаёт пост', async () => {
  const res = await request(app).post('/api/posts').auth(token, { type: 'bearer' }).send({ title: 'Новости', tags: ['node'] }).expect(201);
  post = res.body.id;
  expect(res.body.authorId).toBe(author.id);
});
test('чтение и изменение поста', async () => {
  await request(app).get('/api/posts/' + post).auth(token, { type: 'bearer' }).expect(200);
  await request(app).patch('/api/posts/' + post).auth(token, { type: 'bearer' }).send({ published: true }).expect(200);
  const res = await request(app).get('/api/posts?published=true&limit=1').auth(token, { type: 'bearer' }).expect(200);
  expect(res.body.data[0].id).toBe(post);
});
test('чужой пост защищён', () => request(app).delete('/api/posts/' + post).auth(other, { type: 'bearer' }).expect(403));
test('автор удаляет пост', () => request(app).delete('/api/posts/' + post).auth(token, { type: 'bearer' }).expect(204));
test('список пользователей закрыт для USER', () => request(app).get('/api/users').auth(token, { type: 'bearer' }).expect(403));
test('refresh и отзыв сессии', async () => {
  await request(app).post('/auth/refresh').set('Cookie', cookie).expect(200);
  await request(app).post('/auth/logout').set('Cookie', cookie).expect(204);
  await request(app).post('/auth/refresh').set('Cookie', cookie).expect(401);
});
test('JWT содержит идентификатор, аудиторию и срок действия', () => {
  const claims = require('jsonwebtoken').decode(accessToken({ id: 42 }));
  expect(claims).toMatchObject({ sub: '42', aud: 'blog-api' });
  expect(claims.exp - claims.iat).toBe(900);
});


test('чат проверяет JWT и доставляет сообщения комнаты', async () => {
  const server = require('node:http').createServer(app);
  const io = require('../src/chat')(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const connect = token => require('socket.io-client').io(url, { auth: { token }, reconnection: false, transports: ['websocket'] });
  const bad = connect('invalid');
  const client = connect(token);
  const once = (socket, event) => new Promise(resolve => socket.once(event, resolve));
  try {
    const [error, list] = await Promise.all([once(bad, 'connect_error'), once(client, 'users:online')]);
    expect(error.message).toBe('Authentication required');
    expect(list).toContainEqual({ id: author.id, name: author.name });
    client.emit('room:join', 'general');
    const delivery = once(client, 'room:message');
    client.emit('room:message', { room: 'general', text: 'Привет' });
    expect(await delivery).toMatchObject({ room: 'general', text: 'Привет' });
  } finally {
    client.disconnect();
    bad.disconnect();
    await new Promise(resolve => io.close(resolve));
  }
});

test('модератор управляет тегами, читатель может их просматривать', async () => {
  const tags = '/api/tags';
  await request(app).post(tags).auth(token, { type: 'bearer' }).send({ name: 'web' }).expect(403);
  await db.user.update({ where: { id: author.id }, data: { role: 'MODERATOR' } });
  const created = await request(app).post(tags).auth(token, { type: 'bearer' }).send({ name: 'web' }).expect(201);
  const url = tags + '/' + created.body.id;
  await request(app).patch(url).auth(token, { type: 'bearer' }).send({ name: 'backend' }).expect(200);
  await request(app).get(url).auth(other, { type: 'bearer' }).expect(200);
  const list = await request(app).get(tags + '?search=backend').auth(other, { type: 'bearer' }).expect(200);
  expect(list.body.meta.total).toBe(1);
  await request(app).delete(url).auth(token, { type: 'bearer' }).expect(204);
});
test('Swagger UI и спецификация доступны', async () => {
  await request(app).get('/api/docs/').expect(200);
  const res = await request(app).get('/api/docs/openapi.json').expect(200);
  expect(res.body.paths['/api/posts/{id}'].patch).toBeDefined();
});
