import mongoose from 'mongoose';
import { config } from './config';
import { createApp } from './app';

mongoose.connect(config.mongoUri).then(() => {
  createApp().listen(config.port, () => console.log(`API listening on :${config.port}`));
}).catch((e) => { console.error('Mongo connection failed', e.message); process.exit(1); });
