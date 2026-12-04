const { pool } = require('./db.js');

async function checkSchema() {
  try {
    const [rows] = await pool.query('DESCRIBE siak_gunungwangi');
    console.log(JSON.stringify(rows, null, 2));
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkSchema();
