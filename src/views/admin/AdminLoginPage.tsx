import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2, ShieldAlert } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from '@/src/lib/router';
import { Button } from '../../components/ui/Button';
import { useAdminAuth } from '../../context/AuthContext';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import {
  sanitizeAdminRedirectPath,
  validateAdminLoginInput,
} from '../../utils/adminAuth';
import { usePageSeo } from '../../utils/seo';

interface LoginLocationState {
  from?: string;
}

export default function AdminLoginPage() {
  const { settings } = useSiteSettings();
  const {
    user,
    isInitializing,
    isAuthorizedAdmin,
    isLoggingIn,
    authError,
    clearAuthError,
    loginAdmin,
  } = useAdminAuth();

  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const state = (location.state as LoginLocationState | null) ?? null;
  const redirectTarget = sanitizeAdminRedirectPath(
    searchParams.get('from') || state?.from
  );

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  usePageSeo({
    title: `Admin Login — ${settings.brandName}`,
    description: `Authorized administrator sign-in for ${settings.brandName}.`,
    robots: 'noindex, nofollow',
  });

  // Redirect directly to the administrator panel if already authenticated and authorized
  if (!isInitializing && user && isAuthorizedAdmin) {
    return <Navigate to={redirectTarget} replace />;
  }

  const displayedError = submitError || authError;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoggingIn) return;

    const validation = validateAdminLoginInput(email, password);
    setEmailError(validation.emailError ?? null);
    setPasswordError(validation.passwordError ?? null);

    if (!validation.valid) {
      setSubmitError(null);
      clearAuthError();
      return;
    }

    setSubmitError(null);
    clearAuthError();

    const result = await loginAdmin(validation.email, validation.password);
    if (result.ok) {
      navigate(redirectTarget, { replace: true });
    } else if (result.error) {
      setSubmitError(result.error);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-[#101010] px-4 py-8 text-[#F5F3EC] [padding-bottom:max(2rem,env(safe-area-inset-bottom))] [padding-top:max(2rem,env(safe-area-inset-top))]">
      <main className="mx-auto w-full max-w-[400px]">
        <div className="rounded-lg border border-[#292929] bg-[#181818] p-6 sm:p-7">
          {/* Minimal MEXICANA branding */}
          <div className="mb-6">
            <Link
              to="/"
              className="inline-flex items-baseline font-display text-xl font-extrabold tracking-[0.06em] text-[#F5F3EC]"
            >
              {settings.brandName}
              <span className="text-[#E64C36]" aria-hidden="true">.</span>
            </Link>
            <h1 className="mt-2 font-display text-lg font-bold tracking-tight text-[#F5F3EC]">
              Administrator Sign In
            </h1>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Authorized access for {settings.brandName} content management.
            </p>
          </div>

          {displayedError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-md border border-[#E64C36]/40 bg-[#E64C36]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#F5F3EC]"
            >
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-[#E64C36]"
                aria-hidden="true"
              />
              <span>{displayedError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Email field */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-[#D4D2CC]"
              >
                Email address
              </label>
              <input
                id="admin-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                disabled={isLoggingIn}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                  if (submitError) setSubmitError(null);
                  if (authError) clearAuthError();
                }}
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? 'admin-email-error' : undefined}
                placeholder="name@example.com"
                className="h-11 w-full rounded-md border border-[#292929] bg-[#101010] px-3.5 text-sm text-[#F5F3EC] placeholder:text-[#666666] transition-colors focus:border-[#E64C36] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />
              {emailError ? (
                <p
                  id="admin-email-error"
                  role="alert"
                  className="text-xs text-[#E64C36]"
                >
                  {emailError}
                </p>
              ) : null}
            </div>

            {/* Password field */}
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-medium text-[#D4D2CC]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  disabled={isLoggingIn}
                  value={password}
                  onChange={(e) => {
                    // Preserve exact entered password without trimming
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                    if (submitError) setSubmitError(null);
                    if (authError) clearAuthError();
                  }}
                  aria-invalid={Boolean(passwordError)}
                  aria-describedby={passwordError ? 'admin-password-error' : undefined}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-md border border-[#292929] bg-[#101010] py-2 pr-11 pl-3.5 text-sm text-[#F5F3EC] placeholder:text-[#666666] transition-colors focus:border-[#E64C36] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isLoggingIn}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#8A8A8A] transition-colors hover:text-[#F5F3EC] focus:outline-none focus-visible:text-[#F5F3EC] disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordError ? (
                <p
                  id="admin-password-error"
                  role="alert"
                  className="text-xs text-[#E64C36]"
                >
                  {passwordError}
                </p>
              ) : null}
            </div>

            <div className="pt-1">
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isLoggingIn || isInitializing}
                className="w-full"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  'Sign In'
                )}
              </Button>
            </div>
          </form>
        </div>

        <div className="mt-5 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-[#A3A3A3] transition-colors hover:text-[#F5F3EC]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to {settings.brandName}</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
