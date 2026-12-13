import { useMemo, useState } from 'react';
import {
  Mail,
  MailOpen,
  MessageSquareText,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AdminButton,
  AdminEmptyState,
  AdminLoadingState,
  AdminModal,
  AdminNotice,
  AdminPageHeader,
  ConfirmDialog,
} from '../components/AdminUI';
import useAdminCollection from '../hooks/useAdminCollection';

function formatReceivedDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function MessageDetails({ message, onClose, onToggleRead }) {
  return (
    <AdminModal
      title={message.subject || '(No subject)'}
      description={`Received ${formatReceivedDate(message.receivedAt)}`}
      onClose={onClose}
      size="max-w-2xl"
    >
      <div className="space-y-5 px-5 py-5 sm:px-6">
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-200">{message.senderName}</p>
            <a
              href={`mailto:${message.email}`}
              className="mt-1 block break-all text-xs text-indigo-300 hover:text-indigo-200"
            >
              {message.email}
            </a>
          </div>
          <span
            className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold ${
              message.read
                ? 'bg-slate-400/[0.08] text-slate-400'
                : 'bg-indigo-400/[0.1] text-indigo-200'
            }`}
          >
            {message.read ? 'Read' : 'Unread'}
          </span>
        </div>
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
            Message
          </p>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-300">
            {message.content}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.06] pt-4">
          <AdminButton variant="secondary" onClick={onClose}>Close</AdminButton>
          <AdminButton icon={message.read ? Mail : MailOpen} onClick={onToggleRead}>
            Mark as {message.read ? 'unread' : 'read'}
          </AdminButton>
        </div>
      </div>
    </AdminModal>
  );
}

export default function MessagesManagementPage() {
  const { items, isLoading, error, setError, save, remove, reload } = useAdminCollection('messages');
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [messageToDelete, setMessageToDelete] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [notice, setNotice] = useState('');

  const visibleMessages = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((message) => {
      const matchesFilter = filter === 'All' || (filter === 'Unread' ? !message.read : message.read);
      const matchesSearch =
        !query ||
        [message.senderName, message.email, message.subject, message.content]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(query));
      return matchesFilter && matchesSearch;
    });
  }, [filter, items, search]);

  const openMessage = async (message) => {
    setError('');
    if (!message.read) {
      const updatedMessage = { ...message, read: true };
      if (await save(updatedMessage)) {
        setSelectedMessage(updatedMessage);
        setNotice('Message marked as read.');
      } else {
        setSelectedMessage(message);
      }
    } else {
      setSelectedMessage(message);
    }
  };

  const toggleSelectedRead = async () => {
    const updatedMessage = { ...selectedMessage, read: !selectedMessage.read };
    if (await save(updatedMessage)) {
      setSelectedMessage(updatedMessage);
      setNotice(`Message marked as ${updatedMessage.read ? 'read' : 'unread'}.`);
    }
  };

  const toggleMessageRead = async (message) => {
    const updatedMessage = { ...message, read: !message.read };
    if (await save(updatedMessage)) {
      setNotice(`Message marked as ${updatedMessage.read ? 'read' : 'unread'}.`);
      if (selectedMessage?.id === message.id) setSelectedMessage(updatedMessage);
    }
  };

  const handleDelete = async () => {
    if (await remove(messageToDelete.id)) {
      if (selectedMessage?.id === messageToDelete.id) setSelectedMessage(null);
      setMessageToDelete(null);
      setNotice('Message deleted from demo data.');
    }
  };

  const unreadCount = items.filter((message) => !message.read).length;
  const filters = [
    { label: 'All', count: items.length },
    { label: 'Unread', count: unreadCount },
    { label: 'Read', count: items.length - unreadCount },
  ];

  return (
    <>
      <AdminPageHeader
        eyebrow="Inbox"
        title="Messages"
        description="Review contact form messages and keep track of unread inquiries."
      />
      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}
      {error && (
        <AdminNotice type="error" onDismiss={() => setError('')}>
          {error}
          {items.length === 0 && <button type="button" onClick={reload} className="ml-2 underline">Retry</button>}
        </AdminNotice>
      )}
      {isLoading ? (
        <AdminLoadingState label="Loading messages..." />
      ) : items.length === 0 ? (
        <AdminEmptyState
          title="Your inbox is clear"
          description="Contact messages will appear here. This view currently uses browser demo data."
          icon={MessageSquareText}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex flex-wrap items-center gap-1">
              {filters.map(({ label, count }) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => setFilter(label)}
                  aria-pressed={filter === label}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    filter === label
                      ? 'bg-indigo-400/[0.12] text-indigo-200'
                      : 'text-slate-500 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  {label}
                  <span className="text-[10px] opacity-70">{count}</span>
                </button>
              ))}
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
              <label htmlFor="message-search" className="sr-only">
                Search messages
              </label>
              <input
                id="message-search"
                name="message-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search sender or subject"
                className="w-full rounded-xl border border-white/[0.09] bg-[#080c18] py-2.5 pl-9 pr-3.5 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 focus:border-indigo-400/50 focus:ring-2 focus:ring-indigo-400/10"
              />
            </div>
          </div>

          {visibleMessages.length === 0 ? (
            <AdminEmptyState
              title="No messages match"
              description="Try another search term or switch the message filter."
              icon={Mail}
            />
          ) : (
            <section aria-label="Contact messages" className="space-y-3">
              {visibleMessages.map((message) => (
                <article
                  key={message.id}
                  className={`rounded-2xl border bg-[#0d1222] p-4 transition sm:p-5 ${
                    message.read
                      ? 'border-white/[0.07]'
                      : 'border-indigo-400/[0.18] bg-gradient-to-r from-indigo-400/[0.035] to-[#0d1222]'
                  }`}
                >
                  <div className="flex items-start gap-3 sm:gap-4">
                    <span
                      className={`mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        message.read
                          ? 'bg-white/[0.05] text-slate-500'
                          : 'bg-indigo-400/[0.12] text-indigo-200'
                      }`}
                    >
                      {message.read ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                    </span>
                    <button
                      type="button"
                      onClick={() => openMessage(message)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-start sm:gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-sm ${message.read ? 'font-medium text-slate-300' : 'font-semibold text-white'}`}>
                              {message.senderName}
                            </span>
                            {!message.read && (
                              <span className="rounded-full bg-indigo-400/[0.1] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-indigo-200">
                                New
                              </span>
                            )}
                          </div>
                          <span className="mt-1 block break-all text-xs text-slate-500">{message.email}</span>
                        </div>
                        <time className="shrink-0 text-[10px] text-slate-600">
                          {formatReceivedDate(message.receivedAt)}
                        </time>
                      </div>
                      <span className="mt-3 block truncate text-xs font-semibold text-slate-300">
                        {message.subject || '(No subject)'}
                      </span>
                      <span className="mt-1.5 block line-clamp-2 text-xs leading-relaxed text-slate-500">
                        {message.content}
                      </span>
                    </button>
                  </div>
                  <div className="mt-4 flex justify-end gap-2 border-t border-white/[0.05] pt-3">
                    <AdminButton
                      variant="ghost"
                      icon={message.read ? Mail : MailOpen}
                      className="min-h-9 px-2.5 text-[11px]"
                      onClick={() => toggleMessageRead(message)}
                    >
                      Mark {message.read ? 'unread' : 'read'}
                    </AdminButton>
                    <AdminButton
                      variant="danger"
                      icon={Trash2}
                      className="min-h-9 px-2.5 text-[11px]"
                      onClick={() => setMessageToDelete(message)}
                    >
                      Delete
                    </AdminButton>
                  </div>
                </article>
              ))}
            </section>
          )}
        </>
      )}

      {selectedMessage && (
        <MessageDetails
          message={selectedMessage}
          onClose={() => setSelectedMessage(null)}
          onToggleRead={toggleSelectedRead}
        />
      )}
      {messageToDelete && (
        <ConfirmDialog
          title="Delete message?"
          description={`The message from ${messageToDelete.senderName} will be removed from this browser's demo data.`}
          onCancel={() => setMessageToDelete(null)}
          onConfirm={handleDelete}
        />
      )}
    </>
  );
}
