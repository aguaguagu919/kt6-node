const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const Joi = require('joi');
const { rateLimit } = require('express-rate-limit');
const db = require('../db');
const { accessToken, authenticate, publicUser } = require('../auth');

const credentials = {
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().min(8).max(72).required()
};
const cookie = { httpOnly: true, sameSite: 'strict', secure: (process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production'), path: '/auth' };
const lifetime = 7 * 24 * 60 * 60 * 1000;
const digest = token => crypto.createHash('sha256').update(token).digest('hex');

router.post('/register', async (req, res) => {
  const { value, error } = Joi.object({ ...credentials, name: Joi.string().trim().min(1).max(100).required() }).required().validate(req.body);
  if (error || bcrypt.truncates(value.password)) return res.status(400).json({ error: 'Invalid registration details' });
  const { name, email, password } = value;
  const user = await db.user.create({ data: { name, email, passwordHash: await bcrypt.hash(password, 12) }, select: publicUser });
  res.status(201).json(user);
});
router.post('/login', rateLimit({ store: require('../redis').loginStore(), windowMs: 900000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts' } }), async (req, res) => {
  const { value, error } = Joi.object(credentials).required().validate(req.body);
  if (error) return res.status(400).json({ error: 'Invalid credentials' });
  const user = await db.user.findUnique({ where: { email: value.email } });
  if (!user?.passwordHash || !await bcrypt.compare(value.password, user.passwordHash)) return res.status(401).json({ error: 'Invalid credentials' });
  const refresh = crypto.randomBytes(32).toString('hex');
  await db.session.create({ data: { hash: digest(refresh), userId: user.id, expiresAt: new Date(Date.now() + lifetime) } });
  res.cookie('refresh', refresh, { ...cookie, maxAge: lifetime }).json({ accessToken: accessToken(user) });
});
router.post('/refresh', async (req, res) => {
  const session = await db.session.findUnique({ where: { hash: digest(req.cookies.refresh || '') } });
  if (!session || session.expiresAt <= new Date()) return res.status(401).json({ error: 'Session expired' });
  res.json({ accessToken: accessToken({ id: session.userId }) });
});
router.post('/logout', async (req, res) => {
  await db.session.deleteMany({ where: { hash: digest(req.cookies.refresh || '') } });
  res.clearCookie('refresh', cookie).sendStatus(204);
});
router.get('/me', authenticate, (req, res) => res.json(req.user));
module.exports = router;

