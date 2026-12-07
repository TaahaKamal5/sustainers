import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import Landing from '@/pages/landing';
import OrgHome from '@/pages/org-home';
import MissionsPage from '@/pages/missions';
import MissionDetailPage from '@/pages/mission-detail';
import DonatePage, { DonationReceiptPage } from '@/pages/donate';
import ImpactPage from '@/pages/impact';
import LivePage, { LiveControlPage } from '@/pages/live';
import AdminPage from '@/pages/admin';
import { Wordmark } from '@/components/site-shell';
import { Route, Switch, useLocation, Router as WouterRouter, Link } from 'wouter';

const ExplorePage = lazy(() => import('@/pages/explore'));

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, refetchOnWindowFocus: false } } });

const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: { logoPlacement: 'inside' as const, logoLinkUrl: basePath || '/', logoImageUrl: `${window.location.origin}${basePath}/logo.svg` },
  variables: {
    colorPrimary: 'hsl(214 64% 27%)',
    colorForeground: 'hsl(218 40% 14%)',
    colorMutedForeground: 'hsl(218 16% 40%)',
    colorDanger: 'hsl(4 70% 48%)',
    colorBackground: 'hsl(40 45% 97%)',
    colorInput: 'hsl(40 40% 99%)',
    colorInputForeground: 'hsl(218 40% 14%)',
    colorNeutral: 'hsl(218 30% 30%)',
    fontFamily: "'Figtree', sans-serif",
    borderRadius: '0.9rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[hsl(40_45%_97%)] rounded-3xl w-[440px] max-w-full overflow-hidden shadow-2xl',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'font-display text-2xl text-[hsl(218_40%_14%)]',
    headerSubtitle: 'text-[hsl(218_16%_40%)]',
    socialButtonsBlockButtonText: 'text-[hsl(218_40%_14%)]',
    formFieldLabel: 'text-[hsl(218_40%_14%)]',
    footerActionLink: 'text-[hsl(214_64%_27%)] font-semibold',
    footerActionText: 'text-[hsl(218_16%_40%)]',
    dividerText: 'text-[hsl(218_16%_40%)]',
    identityPreviewEditButton: 'text-[hsl(214_64%_27%)]',
    formFieldSuccessText: 'text-[hsl(150_40%_30%)]',
    alertText: 'text-[hsl(218_40%_14%)]',
    logoBox: 'justify-center',
    logoImage: 'h-10',
    socialButtonsBlockButton: 'border-[hsl(34_24%_82%)]',
    formButtonPrimary: 'bg-[hsl(214_64%_27%)] hover:brightness-110',
    formFieldInput: 'border-[hsl(34_24%_82%)]',
    footerAction: 'bg-transparent',
    dividerLine: 'bg-[hsl(34_24%_82%)]',
    alert: 'border-[hsl(34_24%_82%)]',
    otpCodeFieldInput: 'border-[hsl(34_24%_82%)]',
    formFieldRow: '',
    main: '',
  },
};

function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-[100dvh] place-items-center overflow-hidden maghrib px-4 py-12">
      <div className="absolute inset-0 girih opacity-40" />
      <Link href="/" className="absolute left-6 top-6"><Wordmark light /></Link>
      <div className="relative w-full">{children}</div>
    </div>
  );
}
function SignInPage() {
  return <AuthFrame><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={`${basePath}/admin`} fallbackRedirectUrl={`${basePath}/admin`} /></AuthFrame>;
}
function SignUpPage() {
  return <AuthFrame><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={`${basePath}/admin`} fallbackRedirectUrl={`${basePath}/admin`} /></AuthFrame>;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsub = addListener(({ user }) => {
      const id = user?.id ?? null;
      if (prev.current !== undefined && prev.current !== id) qc.clear();
      prev.current = id;
    });
    return unsub;
  }, [addListener, qc]);
  return null;
}

function ExploreLoader() {
  return <div className="grid h-[100dvh] place-items-center maghrib"><Wordmark light className="lamp" /></div>;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Suspense fallback={<ExploreLoader />}>
        <Switch>
          <Route path="/" component={Landing} />
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route path="/admin" component={AdminPage} />
          <Route path="/admin/:orgSlug" component={AdminPage} />
          <Route path="/admin/:orgSlug/:section" component={AdminPage} />
          <Route path="/:orgSlug" component={OrgHome} />
          <Route path="/:orgSlug/explore" component={ExplorePage} />
          <Route path="/:orgSlug/missions" component={MissionsPage} />
          <Route path="/:orgSlug/missions/:missionSlug" component={MissionDetailPage} />
          <Route path="/:orgSlug/donate" component={DonatePage} />
          <Route path="/:orgSlug/donate/:donationId" component={DonationReceiptPage} />
          <Route path="/:orgSlug/impact" component={ImpactPage} />
          <Route path="/:orgSlug/live" component={LivePage} />
          <Route path="/:orgSlug/live/control" component={LiveControlPage} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkWithRouter() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{ signIn: { start: { title: 'Welcome back, steward', subtitle: 'Sign in to manage your masjid' } }, signUp: { start: { title: 'Join as a steward', subtitle: 'Create an account to help run your masjid' } } }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Router />
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkWithRouter />
    </WouterRouter>
  );
}

export default App;
