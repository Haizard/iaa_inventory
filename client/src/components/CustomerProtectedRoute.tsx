import { Navigate, Outlet } from 'react-router-dom';
import { CUSTOMER_TOKEN_KEY } from '@/lib/customer-api';

export default function CustomerProtectedRoute() {
  if (!localStorage.getItem(CUSTOMER_TOKEN_KEY)) {
    return <Navigate to="/portal/login" replace />;
  }
  return <Outlet />;
}
