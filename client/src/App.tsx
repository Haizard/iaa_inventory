import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import Layout from '@/components/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';
import RequirePermission from '@/components/RequirePermission';
import CustomerProtectedRoute from '@/components/CustomerProtectedRoute';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import ProductsPage from '@/pages/ProductsPage';
import CategoriesPage from '@/pages/CategoriesPage';
import BrandsPage from '@/pages/BrandsPage';
import ResetPasswordPage from '@/pages/ResetPasswordPage';
import SuppliersPage from '@/pages/SuppliersPage';
import SalesPage from '@/pages/SalesPage';
import OrderHistoryPage from '@/pages/OrderHistoryPage';
import PurchasesPage from '@/pages/PurchasesPage';
import InvoicesPage from '@/pages/InvoicesPage';
import CustomersPage from '@/pages/CustomersPage';
import UsersPage from '@/pages/UsersPage';
import ReportsPage from '@/pages/ReportsPage';
import SettingsPage from '@/pages/SettingsPage';
import RolesPage from '@/pages/RolesPage';
import AiAssistantPage from '@/pages/AiAssistantPage';
import OrdersPage from '@/pages/OrdersPage';
import MessagesPage from '@/pages/MessagesPage';

// Public storefront is lazy-loaded so three.js stays out of the staff bundle.
const SiteLayout = lazy(() => import('@/site/SiteLayout'));
const HomePage = lazy(() => import('@/site/pages/HomePage'));
const SiteProductsPage = lazy(() => import('@/site/pages/ProductsPage'));
const ProductDetailPage = lazy(() => import('@/site/pages/ProductDetailPage'));
const AboutPage = lazy(() => import('@/site/pages/AboutPage'));
const ContactPage = lazy(() => import('@/site/pages/ContactPage'));
const BarcodeLookupPage = lazy(() => import('@/site/pages/BarcodeLookupPage'));
const AiShopPage = lazy(() => import('@/site/pages/AiShopPage'));
const CheckoutPage = lazy(() => import('@/site/pages/CheckoutPage'));
const CustomerPortalPage = lazy(() => import('@/pages/CustomerPortalPage'));
const CustomerLoginPage = lazy(() => import('@/pages/CustomerLoginPage'));
const CustomerResetPasswordPage = lazy(() => import('@/pages/CustomerResetPasswordPage'));
const CustomerRegisterPage = lazy(() => import('@/pages/CustomerRegisterPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

function SiteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<SiteFallback />}>
          <Routes>
            {/* Public storefront */}
            <Route element={<SiteLayout />}>
              <Route index element={<HomePage />} />
              <Route path="products" element={<SiteProductsPage />} />
              <Route path="products/:id" element={<ProductDetailPage />} />
              <Route path="scan" element={<BarcodeLookupPage />} />
              <Route path="scan/:code" element={<BarcodeLookupPage />} />
              <Route path="assistant" element={<AiShopPage />} />
              <Route path="checkout" element={<CheckoutPage />} />
              <Route path="about" element={<AboutPage />} />
              <Route path="contact" element={<ContactPage />} />
            </Route>

            {/* Customer portal */}
            <Route path="/portal/login" element={<CustomerLoginPage />} />
            <Route path="/portal/register" element={<CustomerRegisterPage />} />
            <Route path="/portal/reset-password" element={<CustomerResetPasswordPage />} />
            <Route element={<CustomerProtectedRoute />}>
              <Route path="/portal" element={<CustomerPortalPage />} />
            </Route>

            {/* Staff console */}
            <Route path="/admin/login" element={<LoginPage />} />
            <Route path="/admin/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="ai" element={<AiAssistantPage />} />
              <Route
                path="products"
                element={<RequirePermission permission="products.read"><ProductsPage /></RequirePermission>}
              />
              <Route
                path="categories"
                element={<RequirePermission permission="categories.read"><CategoriesPage /></RequirePermission>}
              />
              <Route
                path="brands"
                element={<RequirePermission permission="products.read"><BrandsPage /></RequirePermission>}
              />
              <Route
                path="suppliers"
                element={<RequirePermission permission="suppliers.read"><SuppliersPage /></RequirePermission>}
              />
              <Route
                path="sales"
                element={<RequirePermission permission="sales.read"><SalesPage /></RequirePermission>}
              />
              <Route
                path="sales/history"
                element={<RequirePermission permission="sales.read"><OrderHistoryPage /></RequirePermission>}
              />
              <Route
                path="orders"
                element={<RequirePermission permission="sales.read"><OrdersPage /></RequirePermission>}
              />
              <Route
                path="messages"
                element={<RequirePermission permission="customers.read"><MessagesPage /></RequirePermission>}
              />
              <Route
                path="invoices"
                element={<RequirePermission permission="invoices.read"><InvoicesPage /></RequirePermission>}
              />
              <Route
                path="purchases"
                element={<RequirePermission permission="purchases.read"><PurchasesPage /></RequirePermission>}
              />
              <Route
                path="customers"
                element={<RequirePermission permission="customers.read"><CustomersPage /></RequirePermission>}
              />
              <Route
                path="reports"
                element={<RequirePermission permission="reports.view"><ReportsPage /></RequirePermission>}
              />
              <Route
                path="users"
                element={<RequirePermission permission="users.read"><UsersPage /></RequirePermission>}
              />
              <Route
                path="roles"
                element={<RequirePermission permission="roles.read"><RolesPage /></RequirePermission>}
              />
              <Route
                path="settings"
                element={<RequirePermission permission="settings.manage"><SettingsPage /></RequirePermission>}
              />
            </Route>

            {/* Legacy links */}
            <Route path="/login" element={<Navigate to="/admin/login" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
