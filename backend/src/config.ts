import 'dotenv/config';
export const config = {
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expense_tracker',
  accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret',
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret',
  corsOrigins: (process.env.CORS_ORIGINS || '*').split(',').map((s) => s.trim()),
  timezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  openrouterKey: process.env.OPENROUTER_API_KEY || '',
  openrouterModels: (process.env.OPENROUTER_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean),
  vapidPublic: process.env.VAPID_PUBLIC_KEY || '',
  vapidPrivate: process.env.VAPID_PRIVATE_KEY || '',
  vapidSubject: process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
  reminderSecret: process.env.REMINDER_SECRET || '',
  extraProviders: JSON.parse(process.env.AI_EXTRA_PROVIDERS || '[]') as { name: string; baseUrl: string; apiKey: string; models: string[] }[],
};
if (process.env.NODE_ENV === 'production' && config.accessSecret === 'dev-access-secret') {
  throw new Error('JWT secrets must be set in production');
}
