import { existsSync } from 'node:fs';
import { MongoClient } from 'mongodb';

for (const path of ['apps/api/.env', '.env']) if (existsSync(path)) process.loadEnvFile(path);
const action = process.argv[2];
const apply = process.argv.includes('--apply');
const mongo = new MongoClient(
  process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/lms?replicaSet=rs1',
  { maxPoolSize: 2, serverSelectionTimeoutMS: 5000 },
);
try {
  await mongo.connect();
  const db = mongo.db(process.env.MONGO_DB ?? 'lms');
  if (action === 'cleanup-test-courses') {
    // Restrict to the exact generators shipped with this repository and test mentor.
    const mentor = await db
      .collection('users')
      .findOne({ email: 'uji-mentor@contoh.id', role: 'mentor' });
    if (!mentor) {
      const count = await db
        .collection('courses')
        .countDocuments({ title: /^Kursus .* (Uji|UI) / });
      if (count)
        throw new Error('Mentor uji tidak ditemukan; kandidat perlu diperiksa sebelum pembersihan');
      console.log('Tidak ada kursus uji yang cocok; tidak ada data dihapus.');
      process.exitCode = 0;
    } else {
      const filter = {
        mentorId: String(mentor._id),
        title: {
          $regex:
            '^Kursus (?:Mentor|Admin|Reject|Konten|Belajar|Sistem|Bayar|Siswa) (?:Uji|UI) [a-z0-9]{7,12}$',
        },
      };
      const rows = await db.collection('courses').find(filter).toArray();
      console.log(
        JSON.stringify(
          { action, apply, candidates: rows.map((c) => ({ id: String(c._id), title: c.title })) },
          null,
          2,
        ),
      );
      if (apply && rows.length) {
        const session = mongo.startSession();
        try {
          await session.withTransaction(async () => {
            for (const course of rows) {
              await db
                .collection('course_cleanup_backups')
                .updateOne(
                  { _id: course._id },
                  { $setOnInsert: { course, backedUpAt: new Date() } },
                  { upsert: true, session },
                );
              await db
                .collection('courses')
                .deleteOne(
                  { ...filter, _id: course._id, updatedAt: course.updatedAt },
                  { session },
                );
            }
          });
        } finally {
          await session.endSession();
        }
        console.log(
          `Pembersihan selesai; ${rows.length} kandidat dicadangkan di course_cleanup_backups. Jalankan reindex.`,
        );
      }
    }
  } else if (action === 'audit-indexes') {
    const required = {
      courses: [
        [{ slug: 1 }, { unique: true }],
        [{ status: 1, studentsCount: -1 }, {}],
      ],
      users: [[{ email: 1 }, { unique: true }]],
      enrollments: [
        [{ userId: 1, courseId: 1 }, { unique: true }],
        [{ courseId: 1 }, {}],
      ],
      transactions: [[{ orderId: 1 }, { unique: true }]],
      assignment_submissions: [[{ studentId: 1, courseId: 1 }, {}]],
      auth_otps: [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
      refresh_sessions: [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
      email_challenges: [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
      sso_tokens: [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]],
    };
    for (const [name, definitions] of Object.entries(required)) {
      const indexes = await db
        .collection(name)
        .listIndexes()
        .toArray()
        .catch((e) => {
          if (e.code === 26) return [];
          throw e;
        });
      for (const [key, options] of definitions) {
        const found = indexes.find((index) => JSON.stringify(index.key) === JSON.stringify(key));
        const valid = found && Object.entries(options).every(([k, v]) => found[k] === v);
        if (apply && !valid) await db.collection(name).createIndex(key, options);
        console.log(
          `${name} ${JSON.stringify(key)}: ${valid ? 'ok' : apply ? 'created' : 'missing/mismatch'}`,
        );
      }
    }
  } else
    throw new Error('Gunakan cleanup-test-courses atau audit-indexes; --apply untuk menerapkan.');
} finally {
  await mongo.close();
}
