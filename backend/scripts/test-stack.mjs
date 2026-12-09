// Local testing only: in-memory MongoDB + API on :4001, so your real database is never touched.
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { spawn } from 'child_process';
const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
const env = { ...process.env, MONGODB_URI: rs.getUri('expense_tracker'), PORT: '4001', DNS_SERVERS: '', OPENROUTER_API_KEY: '', AI_EXTRA_PROVIDERS: '[]' };
spawn('npx', ['tsx', 'src/server.ts'], { env, stdio: 'inherit', shell: true });
