const router = require('express').Router();
const Joi = require('joi');
const db = require('../db');
const { roles } = require('../auth');
const { paging, idParam } = require('../validation');
const edit = roles('ADMIN', 'MODERATOR');
function validateName(req, res, next) {
  const { error, value } = Joi.object({ name: Joi.string().trim().min(1).max(40).required() }).required().validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  req.body = value;
  next();
}
router.get('/', paging, async (req, res) => {
  const { page, limit, search } = req.filters;
  const where = search ? { name: { contains: search } } : {};
  const [data, total] = await db.$transaction([
    db.tag.findMany({ where, take: limit, skip: (page - 1) * limit, orderBy: { name: 'asc' } }),
    db.tag.count({ where })
  ]);
  res.json({ data, meta: { total, page, limit, pages: Math.ceil(total / limit) } });
});
router.get('/:id', idParam, async (req, res) => res.json(await db.tag.findUniqueOrThrow({ where: { id: req.itemId } })));
router.post('/', edit, validateName, async (req, res) => res.status(201).json(await db.tag.create({ data: req.body })));
router.patch('/:id', edit, idParam, validateName, async (req, res) => res.json(await db.tag.update({ where: { id: req.itemId }, data: req.body })));
router.delete('/:id', edit, idParam, async (req, res) => {
  await db.tag.delete({ where: { id: req.itemId } });
  res.sendStatus(204);
});
module.exports = router;
