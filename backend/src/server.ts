import dns from 'dns';
import mongoose from 'mongoose';
import { config } from './config';
import { createApp } from './app';

// Some Windows setups refuse SRV lookups from Node's resolver (needed for mongodb+srv://). Optional override.
if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()));

mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15000 }).then(() => {
  console.log('MongoDB connected');
  createApp().listen(config.port, () => console.log(`API listening on :${config.port}`));
}).catch((e) => { console.error('Mongo connection failed:', e.message); process.exit(1); });
