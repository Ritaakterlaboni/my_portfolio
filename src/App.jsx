import { useEffect } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import HeroSection from './components/HeroSection';
import AboutSection from './components/AboutSection';
import SkillsSection from './components/SkillsSection';
import ServicesSection from './components/ServicesSection';
import ResumeSection from './components/ResumeSection';
import PortfolioSection from './components/PortfolioSection';
import ContactSection from './components/ContactSection';
import Footer from './components/Footer';
import AuthSlider from './components/AuthSlider';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './admin/components/AdminLayout';
import AdminDashboardPage from './admin/pages/AdminDashboardPage';
import ProjectsManagementPage from './admin/pages/ProjectsManagementPage';
import SkillsManagementPage from './admin/pages/SkillsManagementPage';
import EducationManagementPage from './admin/pages/EducationManagementPage';
import ExperienceManagementPage from './admin/pages/ExperienceManagementPage';
import MessagesManagementPage from './admin/pages/MessagesManagementPage';
import AdminSettingsPage from './admin/pages/AdminSettingsPage';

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

  /* ───── Handle section scroll when returning from /login or /signup ───── */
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
    <div className="relative min-h-screen bg-[#050713] text-slate-100 selection:bg-indigo-500/30 selection:text-cyan-200 overflow-x-hidden">
      {/* Global Background Ambient Glows */}
      <div className="fixed top-0 left-1/4 -z-10 h-[500px] w-[500px] rounded-full bg-blue-600/10 blur-[160px] pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 -z-10 h-[600px] w-[600px] rounded-full bg-purple-600/10 blur-[180px] pointer-events-none" />

      {/* Main Layout Navigation */}
      <Navbar />

      {/* Page Sections */}
      <main id="main-content">
        <HeroSection />
        <AboutSection />
        <SkillsSection />
        <ServicesSection />
        <ResumeSection />
        <PortfolioSection />
        <ContactSection />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<AuthSlider />} />
      <Route path="/signup" element={<AuthSlider />} />
      <Route path="/admin" element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboardPage />} />
        <Route path="projects" element={<ProjectsManagementPage />} />
        <Route path="skills" element={<SkillsManagementPage />} />
        <Route path="education" element={<EducationManagementPage />} />
        <Route path="experience" element={<ExperienceManagementPage />} />
        <Route path="messages" element={<MessagesManagementPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
}
