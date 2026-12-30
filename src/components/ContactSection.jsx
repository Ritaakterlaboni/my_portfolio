import { useRef, useState } from 'react';
import {
  FaEnvelope,
  FaPhoneAlt,
  FaMapMarkerAlt,
  FaGithub,
  FaLinkedinIn,
  FaFacebookF,
  FaPaperPlane,
  FaCheck,
  FaCopy,
} from 'react-icons/fa';
import SectionHeading from './SectionHeading.jsx';
import { useGitHubProfile } from '../hooks/useGitHubProfile.js';
import { messageService } from '../services/messageService';
import {
  applyContactSubmissionOutcome,
  createSubmissionGate,
  runContactSubmission,
} from '../services/messageUiState';

export default function ContactSection() {
  const { safeProfileUrl } = useGitHubProfile({ autoFetch: false });
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState(null); // 'success' | 'error' | null
  const [submitError, setSubmitError] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const submissionGate = useRef(null);
  if (!submissionGate.current) submissionGate.current = createSubmissionGate();

  const handleCopyEmail = () => {
    navigator.clipboard.writeText('ritaakterlaboni4@gmail.com');
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2200);
  };

  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) errs.name = 'Please provide your name.';
    else if ([...formData.name.trim()].length > 100) errs.name = 'Name must be 100 characters or fewer.';
    if (!formData.email.trim()) {
      errs.email = 'Please provide your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    } else if ([...formData.email.trim()].length > 254) errs.email = 'Email must be 254 characters or fewer.';
    if (!formData.subject.trim()) errs.subject = 'Please enter a subject.';
    else if ([...formData.subject.trim()].length > 150) errs.subject = 'Subject must be 150 characters or fewer.';
    if (!formData.message.trim()) {
      errs.message = 'Please write a message.';
    } else if (formData.message.trim().length < 10) {
      errs.message = 'Message must be at least 10 characters long.';
    } else if ([...formData.message.trim()].length > 5000) errs.message = 'Message must be 5000 characters or fewer.';
    return errs;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setSubmitStatus(null);
    setSubmitError('');
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submissionGate.current.isPending()) return;
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const submittedFields = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      subject: formData.subject.trim(),
      message: formData.message.trim(),
    };
    setSubmitStatus(null);
    setSubmitError('');

    const outcome = await submissionGate.current.run(async () => {
      setIsSubmitting(true);
      try {
        return await runContactSubmission(submittedFields, (fields) =>
          messageService.submitContactMessage(fields)
        );
      } finally {
        setIsSubmitting(false);
      }
    });

    if (!outcome.started) return;
    const nextState = applyContactSubmissionOutcome(submittedFields, outcome.value);
    setFormData(nextState.formData);
    setSubmitStatus(nextState.submitStatus);
    setSubmitError(nextState.submitError);
    if (nextState.submitStatus === 'success') {
      setTimeout(() => setSubmitStatus(null), 6000);
    }
  };

  return (
    <section id="contact" className="relative py-16 sm:py-32 overflow-hidden">
      {/* Background Glows */}
      <div className="absolute top-1/3 right-10 w-[450px] h-[450px] bg-cyan-600/10 blur-[140px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 left-10 w-[450px] h-[450px] bg-indigo-600/10 blur-[140px] pointer-events-none rounded-full" />

      <div className="relative mx-auto w-[min(1240px,92%)]">
        {/* Section Heading */}
        <SectionHeading
          eyebrow="06. Contact Me"
          title="Let’s Discuss Your"
          highlight="Next Project"
          description="Have a role opening, project opportunity, or want to collaborate? My inbox is always open and I'm ready to contribute."
          center={true}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Direct Contact Details Card */}
          <div className="lg:col-span-5 space-y-6 min-w-0">
            <div className="rounded-3xl border border-white/10 bg-dark-900/70 p-5 sm:p-8 backdrop-blur-xl shadow-glass">
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white mb-2">
                Get in Touch Directly
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-8">
                I am actively seeking frontend and MERN stack engineering opportunities. Feel free to contact me via email or phone.
              </p>

              {/* Contact Detail Rows */}
              <div className="space-y-4">
                {/* Email Item */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-3.5 sm:p-4 transition-all hover:border-indigo-500/40">
                  <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
                    <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 text-base sm:text-lg">
                      <FaEnvelope />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Email</span>
                      <a
                        href="mailto:ritaakterlaboni4@gmail.com"
                        className="block truncate text-xs sm:text-sm font-semibold text-white hover:text-cyan-300 transition-colors"
                      >
                        ritaakterlaboni4@gmail.com
                      </a>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    title="Copy Email"
                    aria-label="Copy email address"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-400 transition-all hover:bg-white/10 hover:text-white"
                  >
                    {copiedEmail ? <FaCheck className="text-emerald-400 text-xs" /> : <FaCopy className="text-xs" />}
                  </button>
                </div>

                {/* Phone Item */}
                <div className="flex items-center gap-3.5 rounded-2xl border border-white/5 bg-white/[0.03] p-4 transition-all hover:border-cyan-500/40">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 text-lg">
                    <FaPhoneAlt />
                  </div>
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Phone</span>
                    <a
                      href="tel:01880102830"
                      className="block text-xs sm:text-sm font-semibold text-white hover:text-cyan-300 transition-colors"
                    >
                      +880 1880-102830
                    </a>
                  </div>
                </div>

                {/* Location Item */}
                <div className="flex items-center gap-3.5 rounded-2xl border border-white/5 bg-white/[0.03] p-4 transition-all hover:border-purple-500/40">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-500/15 text-purple-400 text-lg">
                    <FaMapMarkerAlt />
                  </div>
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">Location</span>
                    <p className="text-xs sm:text-sm font-semibold text-white">
                      Demra, Dhaka, Bangladesh
                    </p>
                  </div>
                </div>
              </div>

              {/* Social Link Badges */}
              <div className="mt-8 pt-6 border-t border-white/10">
                <span className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
                  Find Me Online
                </span>
                <div className="flex gap-3">
                  <a
                    href={safeProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="GitHub"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-950 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white hover:scale-105"
                  >
                    <FaGithub />
                  </a>
                  <a
                    href="https://www.linkedin.com/in/rita-akter-laboni-56a66237a/"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="LinkedIn"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-950 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white hover:scale-105"
                  >
                    <FaLinkedinIn />
                  </a>
                  <a
                    href="https://www.facebook.com/ritaakterlaboni"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Facebook"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-dark-950 text-slate-300 transition-all hover:border-indigo-500 hover:bg-indigo-600 hover:text-white hover:scale-105"
                  >
                    <FaFacebookF />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Premium Contact Form */}
          <div className="lg:col-span-7 min-w-0">
            <div className="rounded-3xl border border-white/10 bg-dark-900/70 p-5 sm:p-9 backdrop-blur-xl shadow-glass">
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white mb-2">
                Send a Direct Message
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed mb-6">
                Fill out the form below and I will get back to you within 24 hours.
              </p>

              {submitStatus === 'success' && (
                <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                    <FaCheck />
                  </span>
                  <div>
                    <p className="font-semibold text-sm text-white">Message sent successfully!</p>
                    <p className="contact-success-subtext text-xs text-emerald-300">Thank you. Your message has been received.</p>
                  </div>
                </div>
              )}

              {submitStatus === 'error' && (
                <div className="mb-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200" role="alert">
                  {submitError}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4 sm:space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Name Input */}
                  <div>
                    <label htmlFor="name" className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                      Your Name <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="name"
                      type="text"
                      name="name"
                      maxLength={100}
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="e.g. Alex Morgan"
                      className={`w-full rounded-xl border bg-dark-950/80 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-indigo-500 focus:shadow-glow-indigo ${
                        errors.name ? 'border-rose-500/80' : 'border-white/10'
                      }`}
                    />
                    {errors.name && <p className="mt-1 text-xs text-rose-400">{errors.name}</p>}
                  </div>

                  {/* Email Input */}
                  <div>
                    <label htmlFor="email" className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                      Your Email <span className="text-rose-400">*</span>
                    </label>
                    <input
                      id="email"
                      type="email"
                      name="email"
                      maxLength={254}
                      value={formData.email}
                      onChange={handleChange}
                      placeholder="e.g. alex@company.com"
                      className={`w-full rounded-xl border bg-dark-950/80 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-indigo-500 focus:shadow-glow-indigo ${
                        errors.email ? 'border-rose-500/80' : 'border-white/10'
                      }`}
                    />
                    {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email}</p>}
                  </div>
                </div>

                {/* Subject Input */}
                <div>
                  <label htmlFor="subject" className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                    Subject <span className="text-rose-400">*</span>
                  </label>
                  <input
                    id="subject"
                    type="text"
                    name="subject"
                    maxLength={150}
                    value={formData.subject}
                    onChange={handleChange}
                    placeholder="e.g. Frontend Developer Role / Web Project Inquiry"
                    className={`w-full rounded-xl border bg-dark-950/80 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-indigo-500 focus:shadow-glow-indigo ${
                      errors.subject ? 'border-rose-500/80' : 'border-white/10'
                    }`}
                  />
                  {errors.subject && <p className="mt-1 text-xs text-rose-400">{errors.subject}</p>}
                </div>

                {/* Message Textarea */}
                <div>
                  <label htmlFor="message" className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                    Your Message <span className="text-rose-400">*</span>
                  </label>
                  <textarea
                    id="message"
                    name="message"
                    maxLength={5000}
                    rows={5}
                    value={formData.message}
                    onChange={handleChange}
                    placeholder="Describe your project, timeline, or position details..."
                    className={`w-full rounded-xl border bg-dark-950/80 p-4 text-sm text-white placeholder-slate-500 outline-none transition-all focus:border-indigo-500 focus:shadow-glow-indigo resize-none ${
                      errors.message ? 'border-rose-500/80' : 'border-white/10'
                    }`}
                  />
                  {errors.message && <p className="mt-1 text-xs text-rose-400">{errors.message}</p>}
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  aria-busy={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 py-4 font-semibold text-white shadow-glow-indigo transition-all duration-300 hover:from-blue-500 hover:to-purple-500 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Sending Message...</span>
                    </>
                  ) : (
                    <>
                      <FaPaperPlane className="text-xs" />
                      <span>Send Message</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

        </div>

      </div>
    </section>
  );
}
