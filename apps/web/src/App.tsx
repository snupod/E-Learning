import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useAuthStore } from './lib/auth-store.js';
import { isExternalUrl, redirectExternalNext } from './lib/sso.js';
import { Footer } from './components/Footer.js';
import { Toaster } from './components/ui/Toaster.js';
import { ConfirmHost } from './components/ui/ConfirmDialog.js';
import { ScreenLoading } from './components/ui/ScreenLoading.js';
const Catalog = lazy(() => import('./pages/Catalog.js').then((m) => ({ default: m.Catalog })));
const CourseDetail = lazy(() =>
  import('./pages/CourseDetail.js').then((m) => ({ default: m.CourseDetail })),
);
const LoginPage = lazy(() => import('./pages/Auth.js').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('./pages/Auth.js').then((m) => ({ default: m.RegisterPage })),
);
const Belajar = lazy(() => import('./pages/Belajar.js').then((m) => ({ default: m.Belajar })));
const Learn = lazy(() => import('./pages/Learn.js').then((m) => ({ default: m.Learn })));
const Verify = lazy(() => import('./pages/Verify.js').then((m) => ({ default: m.Verify })));
const MentorDashboard = lazy(() =>
  import('./pages/Mentor.js').then((m) => ({ default: m.MentorDashboard })),
);
const MentorDashboardPage = lazy(() =>
  import('./pages/Mentor.js').then((m) => ({ default: m.MentorDashboardPage })),
);
const MentorCourseEdit = lazy(() =>
  import('./pages/Mentor.js').then((m) => ({ default: m.MentorCourseEdit })),
);
const MentorQAPage = lazy(() =>
  import('./pages/Mentor.js').then((m) => ({ default: m.MentorQAPage })),
);
const MentorReviewsPage = lazy(() =>
  import('./pages/Mentor.js').then((m) => ({ default: m.MentorReviewsPage })),
);
const MentorParticipantsPage = lazy(() =>
  import('./pages/Mentor.js').then((m) => ({ default: m.MentorParticipantsPage })),
);
const MentorCouponsPage = lazy(() =>
  import('./pages/Mentor.js').then((m) => ({ default: m.MentorCouponsPage })),
);
const AdminDashboard = lazy(() =>
  import('./pages/Admin.js').then((m) => ({ default: m.AdminDashboard })),
);
const AdminArticleEditor = lazy(() =>
  import('./pages/AdminArticleEditor.js').then((m) => ({ default: m.AdminArticleEditor })),
);
const SitePageView = lazy(() =>
  import('./pages/SitePage.js').then((m) => ({ default: m.SitePageView })),
);
const Contact = lazy(() => import('./pages/Contact.js').then((m) => ({ default: m.Contact })));
const Blog = lazy(() => import('./pages/Blog.js').then((m) => ({ default: m.Blog })));
const Bootcamp = lazy(() => import('./pages/Bootcamp.js').then((m) => ({ default: m.Bootcamp })));
const BlogPost = lazy(() => import('./pages/BlogPost.js').then((m) => ({ default: m.BlogPost })));
const PaymentFinish = lazy(() =>
  import('./pages/PaymentFinish.js').then((m) => ({ default: m.PaymentFinish })),
);
// Komponen AssistantChat dinonaktifkan (digantikan widget chat HelpDesk di
// index.html) — modulnya tetap ada bila suatu saat ingin diaktifkan kembali.

export default function App() {
  const { pathname } = useLocation();
  const privatePage =
    !/^\/$|^\/courses(?:\/[^/]+)?\/?$|^\/artikel(?:\/[^/]+)?\/?$|^\/bootcamp\/?$|^\/(?:privasi|ketentuan|tentang-kami|hubungi-kami|verifikasi)\/?$/.test(
      pathname,
    );
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  useEffect(() => {
    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (privatePage) {
      if (!robots) {
        robots = document.createElement('meta');
        robots.name = 'robots';
        document.head.appendChild(robots);
      }
      robots.content = 'noindex, nofollow, nosnippet';
    } else robots?.remove();
  }, [privatePage]);
  const booted = useAuthStore((s) => s.booted);
  if (!booted) {
    return <ScreenLoading label="MENYALAKAN ALAT MONITOR…" full />;
  }
  return (
    <>
      <Toaster />
      <ConfirmHost />
      {/* Widget "Tanya Arjuna" digantikan widget chat HelpDesk (widget.js, lihat index.html).
          Komponen AssistantChat tetap dipertahankan bila suatu saat ingin diaktifkan kembali.
      {!privatePage && (
        <Suspense fallback={null}>
          <AssistantChat />
        </Suspense>
      )} */}
      <Suspense fallback={<ScreenLoading label="Memuat halaman…" full />}>
        <Routes>
          {/* Halaman statis tanpa backend kini di proyek Landing — alihkan ke sana. */}
          <Route path="/web-rme" element={<LandingRedirect to="/web-rme" />} />
          {/* Homepage kini proyek terpisah (../Landing) — alihkan ke sana.
              Tanpa VITE_LANDING_URL (dev lama/satu origin), "/" jatuh ke katalog. */}
          <Route path="/" element={<LandingRedirect />} />
          <Route
            path="/courses"
            element={
              <Shelled>
                <Catalog />
              </Shelled>
            }
          />
          <Route
            path="/courses/:slug"
            element={
              <Shelled>
                <CourseDetail />
              </Shelled>
            }
          />
          <Route
            path="/bootcamp"
            element={
              <Shelled>
                <Bootcamp />
              </Shelled>
            }
          />
          <Route
            path="/artikel"
            element={
              <Shelled>
                <Blog />
              </Shelled>
            }
          />
          <Route
            path="/artikel/:slug"
            element={
              <Shelled>
                <BlogPost />
              </Shelled>
            }
          />
          <Route
            path="/login"
            element={
              <Shelled>
                <GuestOnly>
                  <LoginPage />
                </GuestOnly>
              </Shelled>
            }
          />
          <Route
            path="/register"
            element={
              <Shelled>
                <GuestOnly>
                  <RegisterPage />
                </GuestOnly>
              </Shelled>
            }
          />
          <Route
            path="/verifikasi"
            element={
              <Shelled>
                <Verify />
              </Shelled>
            }
          />
          <Route
            path="/privasi"
            element={
              <Shelled>
                <SitePageView slug="privasi" />
              </Shelled>
            }
          />
          <Route
            path="/ketentuan"
            element={
              <Shelled>
                <SitePageView slug="ketentuan" />
              </Shelled>
            }
          />
          <Route path="/tentang-kami" element={<LandingRedirect to="/tentang-kami" />} />
          <Route
            path="/hubungi-kami"
            element={
              <Shelled>
                <Contact />
              </Shelled>
            }
          />
          <Route
            path="/payment/finish"
            element={
              <Shelled>
                <PaymentFinish />
              </Shelled>
            }
          />
          <Route path="/profil" element={<Navigate to="/belajar" replace />} />
          <Route
            path="/belajar"
            element={
              <Guarded>
                <Shelled>
                  <Belajar />
                </Shelled>
              </Guarded>
            }
          />
          <Route
            path="/belajar/:courseId"
            element={
              <Guarded>
                <Shelled showFooter={false}>
                  <Learn />
                </Shelled>
              </Guarded>
            }
          />
          <Route
            path="/mentor/kursus"
            element={
              <RoleGuard role="mentor" allowAdmin>
                <MentorDashboard />
              </RoleGuard>
            }
          />
          <Route
            path="/mentor"
            element={
              <RoleGuard role="mentor" allowAdmin>
                <MentorDashboardPage />
              </RoleGuard>
            }
          />
          <Route
            path="/mentor/tanya-jawab"
            element={
              <RoleGuard role="mentor" allowAdmin>
                <MentorQAPage />
              </RoleGuard>
            }
          />
          <Route
            path="/mentor/ulasan"
            element={
              <RoleGuard role="mentor" allowAdmin>
                <MentorReviewsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/mentor/kupon"
            element={
              <RoleGuard role="mentor" allowAdmin>
                <MentorCouponsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/mentor/peserta"
            element={
              <RoleGuard role="mentor" allowAdmin>
                <MentorParticipantsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/mentor/courses/:courseId"
            element={
              <RoleGuard role="mentor" allowAdmin>
                <MentorCourseEdit />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/artikel/baru"
            element={
              <RoleGuard role="admin">
                <AdminArticleEditor />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/artikel/:id"
            element={
              <RoleGuard role="admin">
                <AdminArticleEditor />
              </RoleGuard>
            }
          />
          <Route
            path="/admin/*"
            element={
              <RoleGuard role="admin">
                <AdminDashboard />
              </RoleGuard>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

/** Path publik-statis di origin LMS → proyek Landing (origin terpisah).
 *  `to` = path di Landing (kosong untuk homepage "/"). */
function LandingRedirect({ to = '' }: { to?: string }) {
  const landingBase = import.meta.env.VITE_LANDING_URL as string | undefined;
  const landingUrl = landingBase ? `${landingBase.replace(/\/+$/, '')}${to}` : undefined;
  useEffect(() => {
    if (landingUrl) window.location.href = landingUrl;
  }, [landingUrl]);
  if (landingUrl) {
    return (
      <div className="grid min-h-screen place-items-center font-mono text-sm tracking-widest text-[var(--fg-soft)]">
        MEMBUKA HALAMAN UTAMA…
      </div>
    );
  }
  return <Navigate to="/courses" replace />;
}

function Shelled({ children, showFooter = true }: { children: ReactNode; showFooter?: boolean }) {
  return (
    <div className="flex min-h-screen flex-col">
      {children}
      {showFooter && <Footer />}
    </div>
  );
}

function RoleGuard({
  role,
  children,
  allowAdmin,
}: {
  role: 'mentor' | 'admin';
  children: ReactNode;
  allowAdmin?: boolean;
}) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.role !== role && !(allowAdmin && user.role === 'admin'))
    return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Guarded({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

/** Untuk halaman login/daftar: pengunjung yang sudah masuk dialihkan ke panelnya.
 *  Bila ada `next` eksternal (alur SSO aplikasi ekosistem), kirim token SSO lalu pindah.
 *  `?force=1` menampilkan formulir walau masih masuk — dipakai alur keluar dari
 *  aplikasi ekosistem agar pengguna bisa masuk dengan akun lain. */
function GuestOnly({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const [params] = useSearchParams();
  const next = params.get('next');
  const force = params.get('force') === '1';
  if (user && isExternalUrl(next) && !force) {
    return <SsoExternalRedirect next={next as string} />;
  }
  if (user && !force) {
    return (
      <Navigate
        to={user.role === 'mentor' ? '/mentor' : user.role === 'admin' ? '/admin' : '/belajar'}
        replace
      />
    );
  }
  return <>{children}</>;
}

/** Menukar sesi LMS menjadi token SSO lalu pindah ke aplikasi ekosistem. */
function SsoExternalRedirect({ next }: { next: string }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void redirectExternalNext(next).catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [next, attempt]);
  if (failed)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p>Tidak dapat menghubungkan akun ke AI Tools.</p>
          <button
            className="mt-4 underline"
            onClick={() => {
              setFailed(false);
              setAttempt((a) => a + 1);
            }}
          >
            Coba lagi
          </button>
        </div>
      </div>
    );
  return (
    <div className="grid min-h-screen place-items-center font-mono text-sm tracking-widest text-[var(--fg-soft)]">
      MENYIAPKAN APLIKASI…
    </div>
  );
}
