require('dotenv').config({ quiet: true });
const express = require('express');
const helmet = require('helmet');
const cookies = require('cookie-parser');
const { authenticate, roles, publicUser, secret } = require('./auth');
const { idParam } = require('./validation');
const db = require('./db');
secret();
const app = express();
app.use(helmet(), express.json({ limit: '10kb' }), cookies());
app.get('/health', (req, res) => res.json({ status: 'ok' }));
const docs = require('swagger-ui-express');
const spec = require('./config/openapi.json');
app.get('/api/docs/openapi.json', (req, res) => res.json(spec));
app.use('/api/docs', docs.serve, docs.setup(spec));
app.use('/api/tags', authenticate, require('./routes/tags'));
app.use('/auth', require('./routes/auth'));
app.use('/api/posts', authenticate, require('./routes/posts'));
app.use('/api/users', authenticate, require('./routes/users'));
app.patch('/admin/users/:id/role', authenticate, roles('ADMIN'), idParam, async (req, res) => {
  const role = req.body?.role;
  if (!['USER', 'MODERATOR', 'ADMIN'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  res.json(await db.user.update({ where: { id: req.itemId }, data: { role }, select: publicUser }));
});
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use(require('./middleware/errorHandler'));
module.exports = app;

