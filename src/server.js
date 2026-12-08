require('dotenv').config({ quiet: true });
const { client } = require('./redis');
async function start() {
  if (client) await client.connect();
  const server = require('node:http').createServer(require('./app'));
  require('./chat')(server);
  server.listen(process.env.PORT || 3000);
}
start().catch(err => { console.error(err); process.exit(1); });
