import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { loginFormSchema } from '../utils/validators';
import { extractApiErrorMessage, extractFieldErrors } from '../utils/formatters';

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState('');

  const destination = location.state?.from?.pathname || '/';

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to={destination} replace />;
  }

  const onSubmit = async (values) => {
    setServerError('');
    try {
      const loggedInUser = await login(values);
      toast.success(`Welcome back, ${loggedInUser.name}`);
      navigate(destination, { replace: true });
    } catch (err) {
      const fieldErrors = extractFieldErrors(err);
      for (const [field, message] of Object.entries(fieldErrors)) {
        setError(field, { type: 'server', message });
      }
      setServerError(extractApiErrorMessage(err, 'Invalid email or password.'));
    }
  };

  const fillDemoAccount = () => {
    setValue('email', 'demo@pulseboard.dev', { shouldValidate: true });
    setValue('password', 'DemoPassword123!', { shouldValidate: true });
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <span
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-lg font-bold text-white shadow-sm"
            aria-hidden="true"
          >
            P
          </span>
        </div>
        <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-slate-900">
          Sign in to PulseBoard
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Real-time HTTP uptime monitoring and automated incident tracking
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-8 shadow-sm sm:px-8">
          {serverError ? (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {serverError}
            </div>
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-slate-700">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'login-email-error' : undefined}
                {...register('email')}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
              {errors.email ? (
                <p id="login-email-error" className="mt-1 text-xs font-medium text-rose-600">
                  {errors.email.message}
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'login-password-error' : undefined}
                {...register('password')}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
              {errors.password ? (
                <p id="login-password-error" className="mt-1 text-xs font-medium text-rose-600">
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs text-slate-700">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-indigo-950">Seeded Demo Account</p>
                <p className="mt-0.5 text-slate-600">
                  <code>demo@pulseboard.dev</code> / <code>DemoPassword123!</code>
                </p>
              </div>
              <button
                type="button"
                onClick={fillDemoAccount}
                className="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                Use demo
              </button>
            </div>
          </div>

          <p className="mt-6 text-center text-sm text-slate-600">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-500">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
