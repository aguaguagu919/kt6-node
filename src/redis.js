const { createClient } = require('redis');
const { RedisStore } = require('rate-limit-redis');
const client = process.env.REDIS_URL ? createClient({ url: process.env.REDIS_URL }) : null;
client?.on('error', err => console.error('Redis:', err.message));
function loginStore() {
  if (client) return new RedisStore({ prefix: 'blog:login:', sendCommand: (...args) => client.sendCommand(args) });
}
module.exports = { client, loginStore };
