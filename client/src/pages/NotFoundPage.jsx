import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/ui/BrandLogo';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <BrandLogo size="md" showWordmark={false} className="mb-4" />
      <p className="text-sm font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
        404 Error
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
        The page you requested does not exist or may have been moved.
      </p>
      <Link
        to="/"
        className="mt-6 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
      >
        Back to Dashboard
      </Link>
    </div>
  );
}
