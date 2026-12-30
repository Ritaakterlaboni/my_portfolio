import { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import AboutSection from './components/AboutSection';
import SkillsSection from './components/SkillsSection';
import ServicesSection from './components/ServicesSection';
import ResumeSection from './components/ResumeSection';
import PortfolioSection from './components/PortfolioSection';
import GitHubSection from './components/GitHubSection';
import ContactSection from './components/ContactSection';
import Footer from './components/Footer';
import AuthSlider from './components/AuthSlider';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './admin/components/AdminLayout';
import AdminDashboardPage from './admin/pages/AdminDashboardPage';
import MessagesManagementPage from './admin/pages/MessagesManagementPage';
import ProjectsManagementPage from './admin/pages/ProjectsManagementPage';
import { recordPublicPageView } from './services/publicViewService.js';

const BlogListPage = lazy(() => import('./pages/BlogListPage'));
const BlogPostPage = lazy(() => import('./pages/BlogPostPage'));
const BlogManagementPage = lazy(() => import('./admin/pages/BlogManagementPage'));
const SkillsManagementPage = lazy(() => import('./admin/pages/SkillsManagementPage'));

function BlogRouteFallback() {
  return (
    <div className="blog-page-shell flex min-h-screen items-center justify-center bg-[#050713] text-slate-300" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <span className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
        <span className="text-sm">Loading blog…</span>
      </div>
    </div>
  );
}

function HomePage() {
  const location = useLocation();

  /* ───── Scroll-reveal Intersection Observer ───── */
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -40px 0px',
      }
    );

    const revealElements = document.querySelectorAll('.reveal');
    revealElements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  /* ───── Handle section scroll when returning from /login ───── */
  useEffect(() => {
    const targetId = location.state?.scrollTo;
    if (!targetId) return;

    const timer = setTimeout(() => {
      const element = document.getElementById(targetId);
      if (element) {
        const topOffset = document.querySelector('header > div').getBoundingClientRect().height + 29;
        const elementPosition = element.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - topOffset;
        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth',
        });
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [location.state]);

  return (
    <div className="portfolio-home-shell relative min-h-screen bg-[#050713] text-slate-100 selection:bg-indigo-500/30 selection:text-cyan-200 overflow-x-hidden">
      {/* Global Background Ambient Glows */}
      <div className="fixed top-0 left-1/4 -z-10 h-[500px] w-[500px] rounded-full bg-blue-600/10 blur-[160px] pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 -z-10 h-[600px] w-[600px] rounded-full bg-purple-600/10 blur-[180px] pointer-events-none" />

      {/* Main Layout Navigation */}
      <Navbar />

      {/* Page Sections */}
      <main id="main-content" className="portfolio-home-main">
        <HeroSection />
        <AboutSection />
        <SkillsSection />
        <ServicesSection />
        <ResumeSection />
        <PortfolioSection />
        <GitHubSection />
        <ContactSection />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}

export default function App() {
  const location = useLocation();

  useEffect(() => {
    void recordPublicPageView(location.pathname);
  }, [location.pathname]);

  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route
        path="/blog"
        element={(
          <Suspense fallback={<BlogRouteFallback />}>
            <BlogListPage />
          </Suspense>
        )}
      />
      <Route
        path="/blog/:slug"
        element={(
          <Suspense fallback={<BlogRouteFallback />}>
            <BlogPostPage />
          </Suspense>
        )}
      />
      <Route path="/login" element={<AuthSlider />} />
      <Route path="/signup" element={<Navigate to="/login" replace />} />
      <Route path="/admin" element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboardPage />} />
        <Route path="messages" element={<MessagesManagementPage />} />
        <Route path="projects" element={<ProjectsManagementPage />} />
        <Route
          path="skills"
          element={(
            <Suspense fallback={<div className="p-8 text-sm text-slate-400" role="status">Loading skills manager…</div>}>
              <SkillsManagementPage />
            </Suspense>
          )}
        />
        <Route
          path="blog"
          element={(
            <Suspense fallback={<div className="p-8 text-sm text-slate-400" role="status">Loading blog manager…</div>}>
              <BlogManagementPage />
            </Suspense>
          )}
        />
        <Route path="*" element={<Navigate to="dashboard" replace />} />
      </Route>
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
}
