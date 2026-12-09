import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { hasSession } from './api';
import { Shell, Spinner } from './ui';
import Login from './pages/Login';
import Home from './pages/Home';
const Transactions = lazy(() => import('./pages/Transactions'));
const Wallets = lazy(() => import('./pages/Wallets'));
const Tally = lazy(() => import('./pages/Tally'));
const Closing = lazy(() => import('./pages/Closing'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Budgets = lazy(() => import('./pages/Budgets'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Settings = lazy(() => import('./pages/Settings'));
const Goals = lazy(() => import('./pages/Goals'));

export default function App() {
  const loc = useLocation();
  if (!hasSession() && loc.pathname !== '/login') return <Navigate to="/login" replace />;
  if (loc.pathname === '/login') return <Login />;
  return (
    <Shell>
      <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/transactions" element={<Transactions />} />
        <Route path="/wallets" element={<Wallets />} />
        <Route path="/tally" element={<Tally />} />
        <Route path="/closing" element={<Closing />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/budgets" element={<Budgets />} />
        <Route path="/assistant" element={<Assistant />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/goals" element={<Goals />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </Shell>
  );
}
