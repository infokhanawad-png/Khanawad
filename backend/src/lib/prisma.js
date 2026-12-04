const service = require('../service.mjs').default;

const { db } = service.load();

// The Prisma ORM 8 client Composer builds over the service's database.
module.exports = db.client;
