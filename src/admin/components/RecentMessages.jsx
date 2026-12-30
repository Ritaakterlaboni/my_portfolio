import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Mail, MailOpen, MessageSquareText } from 'lucide-react';
import { AdminEmptyState, AdminLoadingState, AdminNotice } from './AdminUI';
import { getAdminMessages, getSafeMessageError } from '../../services/messageService';

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '??';
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date);
}

export default function RecentMessages() {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await getAdminMessages({ page: 1, limit: 3 });
      setMessages(response.data.messages);
    } catch (requestError) {
      setError(getSafeMessageError(requestError, 'Recent messages could not be loaded.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0d1222]">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Recent Messages</h2>
          <p className="mt-1 text-xs text-slate-500">Latest messages from your inbox</p>
        </div>
        <Link to="/admin/messages" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 transition hover:text-indigo-200">
          Open inbox <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {isLoading ? (
        <AdminLoadingState label="Loading recent messages..." />
      ) : error ? (
        <div className="p-4 sm:p-5">
          <AdminNotice type="error">
            {error}
            <button type="button" onClick={() => void reload()} className="ml-2 underline">Retry</button>
          </AdminNotice>
        </div>
      ) : messages.length === 0 ? (
        <div className="p-4 sm:p-5">
          <AdminEmptyState title="No messages yet" description="New contact form messages will appear here." icon={MessageSquareText} />
        </div>
      ) : (
        <div className="divide-y divide-white/[0.05]">
          {messages.map((message) => (
            <Link
              to="/admin/messages"
              key={message.id}
              className="flex items-start gap-3 px-5 py-4 transition hover:bg-white/[0.02] sm:px-6"
            >
              <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.07] bg-gradient-to-br from-slate-700/70 to-slate-800 text-[11px] font-bold text-slate-200">
                {initials(message.name)}
                <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0d1222] ${message.isRead ? 'bg-slate-600' : 'bg-indigo-400'}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-200 sm:text-sm">{message.name}</p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-slate-400">{message.subject}</p>
                  </div>
                  <time className="shrink-0 pt-0.5 text-[10px] text-slate-600">{formatDate(message.createdAt)}</time>
                </div>
                <p className="mt-1.5 truncate text-[11px] text-slate-500">{message.message}</p>
              </div>
              {message.isRead ? <MailOpen className="mt-1 h-4 w-4 shrink-0 text-slate-600" /> : <Mail className="mt-1 h-4 w-4 shrink-0 text-indigo-300" />}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
