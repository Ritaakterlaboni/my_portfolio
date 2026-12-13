import { ArrowUpRight, Mail } from 'lucide-react';

const messages = [
  {
    name: 'Ayesha Rahman',
    subject: 'Website redesign inquiry',
    preview: 'I would love to discuss a new portfolio website...',
    time: '10:42 AM',
    initials: 'AR',
    unread: true,
  },
  {
    name: 'Daniel Morris',
    subject: 'Frontend developer opportunity',
    preview: 'Your recent work caught our attention...',
    time: 'Yesterday',
    initials: 'DM',
    unread: true,
  },
  {
    name: 'Nadia Karim',
    subject: 'Project collaboration',
    preview: 'Are you available for a quick call this week?',
    time: 'Dec 08',
    initials: 'NK',
    unread: false,
  },
];

export default function RecentMessages() {
  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0d1222]">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Recent Messages</h2>
          <p className="mt-1 text-xs text-slate-500">Latest messages from your inbox</p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 transition hover:text-indigo-200"
        >
          Open inbox <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="divide-y divide-white/[0.05]">
        {messages.map((message, index) => (
          <article
            key={message.name}
            className="flex items-start gap-3 px-5 py-4 transition hover:bg-white/[0.02] sm:px-6"
          >
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.07] bg-gradient-to-br from-slate-700/70 to-slate-800 text-[11px] font-bold text-slate-200">
              {message.initials}
              {message.unread && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0d1222] bg-indigo-400" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-200 sm:text-sm">
                    {message.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">
                    {message.subject}
                  </p>
                </div>
                <time className="shrink-0 pt-0.5 text-[10px] text-slate-600">{message.time}</time>
              </div>
              <p className="mt-1.5 truncate text-[11px] text-slate-500">{message.preview}</p>
            </div>
            {index === 0 && <span className="sr-only">Unread message</span>}
          </article>
        ))}
      </div>

      <div className="border-t border-white/[0.06] px-5 py-3.5 sm:px-6">
        <p className="flex items-center gap-2 text-[11px] text-slate-500">
          <Mail className="h-3.5 w-3.5" />
          Sample inbox messages
        </p>
      </div>
    </section>
  );
}
