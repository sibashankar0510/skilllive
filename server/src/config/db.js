import 'dotenv/config';

export const env = {
  port: process.env.PORT || 4000,
  isProd: process.env.NODE_ENV === 'production',
  
  // Database settings
  databaseUrl: process.env.DATABASE_URL,
  databaseSsl: process.env.DATABASE_SSL === 'true',
  
  // Security
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  
  // Frontend URLs (Support for multiple URLs comma-separated)
  clientUrls: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map(url => url.trim()) : ['http://localhost:5173'],
  
  // LiveKit (Video calling)
  livekitUrl: process.env.LIVEKIT_URL,
  livekitApiKey: process.env.LIVEKIT_API_KEY,
  livekitApiSecret: process.env.LIVEKIT_API_SECRET,
  
  // SMTP (Email)
  smtpHost: process.env.SMTP_HOST,
  smtpPort: parseInt(process.env.SMTP_PORT || '587', 10),
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  smtpFrom: process.env.SMTP_FROM,
};

// Check if LiveKit is fully configured
export const livekitConfigured = () => {
  return Boolean(env.livekitUrl && env.livekitApiKey && env.livekitApiSecret);
};