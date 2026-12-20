require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs'); 

// 🌐 Connects directly to Neon using your root .env variable
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function seedAdmin() {
  const adminEmail = 'admin@test.com';
  const plainPassword = 'password123'; // 🔑 Change this to your preferred password
  const adminName = 'System Administrator';
  const adminRole = 'Admin';

  try {
    console.log('🔄 Checking if Admin user already exists in Neon...');
    const checkUser = await pool.query('SELECT id FROM public.users WHERE email = $1', [adminEmail]);

    if (checkUser.rows.length > 0) {
      console.log('⚠️ Admin user already exists! Skipping seed.');
      return;
    }

    console.log('🔐 Hashing admin password credentials...');
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(plainPassword, saltRounds);

    console.log('🚀 Inserting Admin row into Neon database...');
    const insertQuery = `
      INSERT INTO public.users (email, password_hash, role, name, designation)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, email;
    `;

    const result = await pool.query(insertQuery, [
      adminEmail,
      passwordHash,
      adminRole,
      adminName,
      'System Manager'
    ]);

    console.log('=====================================================');
    console.log('✅ DATABASE SEEDED SUCCESSFULLY!');
    console.log(`👤 User ID: ${result.rows[0].id}`);
    console.log(`📧 Email:   ${result.rows[0].email}`);
    console.log(`🔑 Pass:    ${plainPassword}`);
    console.log('=====================================================');

   } catch (error) {
    // 🔍 Change this line to print the full error detail:
    console.error('❌ Seeding failed full details:', error);
  } finally {
    await pool.end();
  }
}

seedAdmin();