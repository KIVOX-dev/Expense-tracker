// Local dev only: starts a throwaway in-memory MongoDB replica set on port 27018 (data is lost on exit).
import { MongoMemoryReplSet } from 'mongodb-memory-server';
const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 }, instanceOpts: [{ port: 27018 }] });
console.log('DEV MONGO READY', rs.getUri('expense_tracker'));
setInterval(() => {}, 1 << 30);
