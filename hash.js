const bcrypt = require('bcryptjs');

async function run() {
  const passwords = ['admin123', 'cashier123']; // you can add more here
  for (const p of passwords) {
    const hash = await bcrypt.hash(p, 10);
    console.log(p, '=>', hash);
  }
}
run();
