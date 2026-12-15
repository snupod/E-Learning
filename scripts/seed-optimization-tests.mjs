import { MongoClient } from 'mongodb';
import { hash } from 'bcryptjs';
const dbName = process.env.MONGO_DB;
if (!dbName?.startsWith('lms_optimization_test_'))
  throw new Error('Seed hanya boleh di database lms_optimization_test_*');
const client = new MongoClient(
  process.env.MONGO_URI ?? `mongodb://127.0.0.1:27017/${dbName}?replicaSet=rs1`,
);
try {
  await client.connect();
  const passwordHash = await hash('Test12345!', 10);
  for (const role of ['admin', 'mentor', 'student']) {
    await client
      .db(dbName)
      .collection('users')
      .updateOne(
        { email: `uji-${role}@contoh.id` },
        {
          $setOnInsert: {
            name: `Uji ${role}`,
            email: `uji-${role}@contoh.id`,
            passwordHash,
            role,
            isActive: true,
            passwordSet: true,
            emailVerifiedAt: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );
  }
  console.log(`Fixture siap: ${dbName}`);
} finally {
  await client.close();
}
