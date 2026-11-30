import { lazy, Suspense } from 'react';
import App from './App.jsx';
import { ContentProvider } from './content/ContentProvider.jsx';
import './content/content.css';
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));
export default function Entry() {
  if (window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/')) {
    return <Suspense fallback={<main className="content-status">Ouverture de l’espace propriétaire…</main>}><AdminApp /></Suspense>;
  }
  return <ContentProvider><App /></ContentProvider>;
}
