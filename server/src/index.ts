import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';

import prisma from './lib/prisma';
import authRoutes from './routes/auth.routes';
import productRoutes from './routes/product.routes';
import categoryRoutes from './routes/category.routes';
import brandRoutes from './routes/brand.routes';
import supplierRoutes from './routes/supplier.routes';
import saleRoutes from './routes/sale.routes';
import purchaseRoutes from './routes/purchase.routes';
import dashboardRoutes from './routes/dashboard.routes';
import userRoutes from './routes/user.routes';
import roleRoutes from './routes/roles.routes';
import invoiceRoutes from './routes/invoice.routes';
import customerRoutes from './routes/customer.routes';
import orderRoutes from './routes/order.routes';
import contactRoutes from './routes/contact.routes';
import reportRoutes from './routes/report.routes';
import publicRoutes from './routes/public.routes';
import customerAuthRoutes from './routes/customer-auth.routes';
import customerPortalRoutes from './routes/customer-portal.routes';
import reminderRoutes, { cronRouter } from './routes/reminder.routes';
import aiRoutes from './routes/ai.routes';
import settingsRoutes from './routes/settings.routes';
import { resolveAiConfig } from './lib/settings';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Vercel terminates TLS in front of the function; trust the forwarded address so
// rate limiting keys on the visitor rather than the proxy.
app.set('trust proxy', 1);

// Middleware
app.use(cors({ origin: process.env.CORS_ORIGIN || true, credentials: true }));
app.use(express.json());
app.use(morgan('dev'));

// Public storefront (no auth)
app.use('/api/public', publicRoutes);
app.use('/api/customer-auth', customerAuthRoutes);

// Customer portal (customer JWT, scoped to their own invoices)
app.use('/api/customer-portal', customerPortalRoutes);

// Scheduled in-app reminders (Vercel Cron secret)
app.use('/api/cron/payment-reminders', cronRouter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/brands', brandRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/users', userRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reminders', reminderRoutes);

// AI layer: staff assistants (JWT + role scoped) and the public seller bot
app.use('/api/ai', aiRoutes);

// Admin-configurable runtime settings (AI provider key and model)
app.use('/api/settings', settingsRoutes);

// Health check. Environment values are reported only as booleans so this
// endpoint can safely confirm deployment configuration without leaking secrets.
app.get('/api/health', async (_req, res) => {
  const ai = await resolveAiConfig();
  const env = {
    databaseUrl: Boolean(process.env.DATABASE_URL),
    databaseUrlValid: /^postgres(?:ql)?:\/\//i.test(process.env.DATABASE_URL || ''),
    directUrl: Boolean(process.env.DIRECT_URL),
    jwtSecret: Boolean(process.env.JWT_SECRET),
    cronSecret: Boolean(process.env.CRON_SECRET),
    // Reflects the key configured in Settings as well as the environment.
    geminiApiKey: Boolean(ai.apiKey),
    geminiModel: ai.model,
    geminiSource: ai.source,
    mailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM),
    imageStorageConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
  };

  let database: 'ok' | 'error' = 'error';
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = 'ok';
  } catch {
    database = 'error';
  }

  res.json({
    status: 'ok',
    version: 'health-v2',
    timestamp: new Date().toISOString(),
    env,
    database,
  });
});

// Only start the HTTP server when this file is run directly. Vercel imports the
// app as a function, so it must never open a port listener there.
if (process.env.VERCEL !== '1' && require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
}

export default app;
