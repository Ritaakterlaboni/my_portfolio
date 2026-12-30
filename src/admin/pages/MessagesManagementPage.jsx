import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Mail, MailOpen, MessageSquareText, Trash2 } from 'lucide-react';
import {
  AdminButton,
  AdminEmptyState,
  AdminLoadingState,
  AdminModal,
  AdminNotice,
  AdminPageHeader,
} from '../components/AdminUI';
import {
  getAdminMessageStats,
  getAdminMessages,
  getSafeMessageError,
  deleteAdminMessage,
  setMessageReadState,
} from '../../services/messageService';
import {
  applyMessageActionError,
  clampMessagePage,
  createLatestRequestSequence,
  dismissMessageActionError,
  getMessagePageView,
  getMessagePaginationState,
  getNextMessageReadState,
} from '../../services/messageUiState';

const PAGE_SIZE = 10;

function formatCreatedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function MessageDetails({ message, pending, actionError, onDismissActionError, onClose, onToggleRead }) {
  return (
    <AdminModal
      title={message.subject}
      description={`Received ${formatCreatedAt(message.createdAt)}`}
      onClose={onClose}
      size="max-w-2xl"
    >
      {actionError && (
        <div className="px-5 pt-5 sm:px-6">
          <AdminNotice type="error" onDismiss={onDismissActionError}>{actionError}</AdminNotice>
        </div>
      )}
      <div className="space-y-5 px-5 py-5 sm:px-6">
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-200">{message.name}</p>
            <a href={`mailto:${message.email}`} className="mt-1 block break-all text-xs text-indigo-300 hover:text-indigo-200">
              {message.email}
            </a>
          </div>
          <span className={`w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold ${message.isRead ? 'bg-slate-400/[0.08] text-slate-400' : 'bg-indigo-400/[0.1] text-indigo-200'}`}>
            {message.isRead ? 'Read' : 'Unread'}
          </span>
        </div>
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Message</p>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-300">{message.message}</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/[0.06] pt-4">
          <AdminButton variant="secondary" onClick={onClose}>Close</AdminButton>
          <AdminButton icon={message.isRead ? Mail : MailOpen} disabled={pending} onClick={onToggleRead}>
            {pending ? 'Saving...' : `Mark as ${message.isRead ? 'unread' : 'read'}`}
          </AdminButton>
        </div>
      </div>
    </AdminModal>
  );
}

function DeleteMessageConfirmation({ message, pending, error, onClose, onConfirm }) {
  return (
    <AdminModal
      title="Delete message permanently?"
      description="This action permanently removes the contact message from your inbox and cannot be undone."
      onClose={onClose}
      size="max-w-lg"
    >
      <div className="space-y-5 px-5 py-5 sm:px-6">
        <p className="break-words text-sm text-slate-300">
          Delete <span className="font-semibold text-white">{message.subject}</span>?
        </p>
        {error && <AdminNotice type="error">{error}</AdminNotice>}
        <div className="flex flex-col-reverse justify-end gap-2 border-t border-white/[0.06] pt-4 sm:flex-row">
          <AdminButton variant="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton
            variant="danger"
            icon={Trash2}
            disabled={pending}
            aria-busy={pending}
            onClick={onConfirm}
          >
            {pending ? 'Deleting...' : 'Delete permanently'}
          </AdminButton>
        </div>
      </div>
    </AdminModal>
  );
}

export default function MessagesManagementPage() {
  const [messages, setMessages] = useState([]);
  const [stats, setStats] = useState({ total: 0, unread: 0, read: 0 });
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionState, setActionState] = useState({ pendingMessageId: null, actionError: '' });
  const [notice, setNotice] = useState('');
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteState, setDeleteState] = useState({ pendingMessageId: null, error: '' });
  const deleteInFlightRef = useRef(null);
  const queryRef = useRef({ page, filter });
  queryRef.current = { page, filter };
  const requestSequenceRef = useRef(null);
  if (!requestSequenceRef.current) requestSequenceRef.current = createLatestRequestSequence();

  const reload = useCallback(async () => {
    const requestId = requestSequenceRef.current.begin();
    const requestQuery = queryRef.current;
    setIsLoading(true);
    setError('');
    let pageAdjusted = false;
    try {
      const isRead = requestQuery.filter === 'all' ? undefined : requestQuery.filter === 'read';
      const [listResponse, statsResponse] = await Promise.all([
        getAdminMessages({ page: requestQuery.page, limit: PAGE_SIZE, isRead }),
        getAdminMessageStats(),
      ]);
      if (!requestSequenceRef.current.isCurrent(requestId)) return;

      const lastValidPage = clampMessagePage(requestQuery.page, listResponse.data.pagination.totalPages);
      if (lastValidPage !== requestQuery.page) {
        pageAdjusted = true;
        setPage(lastValidPage);
        return;
      }

      setMessages(listResponse.data.messages);
      setTotalPages(listResponse.data.pagination.totalPages);
      setStats(statsResponse.data);
    } catch (requestError) {
      if (requestSequenceRef.current.isCurrent(requestId)) {
        setError(getSafeMessageError(requestError, 'Messages could not be loaded. Try again.'));
      }
    } finally {
      if (requestSequenceRef.current.isCurrent(requestId) && !pageAdjusted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    return () => requestSequenceRef.current.invalidate();
  }, [filter, page, reload]);

  const updateReadState = async (message) => {
    const nextIsRead = getNextMessageReadState(message);
    setActionState((current) => ({
      ...dismissMessageActionError(current),
      pendingMessageId: message.id,
    }));
    setNotice('');
    try {
      const response = await setMessageReadState(message.id, nextIsRead);
      const updated = response.data.message;
      setSelectedMessage((current) => (current?.id === updated.id ? updated : current));
      setActionState((current) => ({
        ...dismissMessageActionError(current),
        pendingMessageId: null,
      }));
      setNotice(`Message marked as ${updated.isRead ? 'read' : 'unread'}.`);
      await reload();
    } catch (requestError) {
      setActionState((current) => applyMessageActionError(
        { ...current, pendingMessageId: null },
        getSafeMessageError(requestError, 'Read status could not be updated. Try again.')
      ));
    } finally {
      setActionState((current) => ({ ...current, pendingMessageId: null }));
    }
  };

  const openDeleteConfirmation = (message) => {
    if (deleteInFlightRef.current) return;
    setNotice('');
    setDeleteState({ pendingMessageId: null, error: '' });
    setDeleteTarget(message);
  };

  const closeDeleteConfirmation = () => {
    if (deleteInFlightRef.current) return;
    setDeleteTarget(null);
    setDeleteState({ pendingMessageId: null, error: '' });
  };

  const confirmDelete = async () => {
    const message = deleteTarget;
    if (!message || deleteInFlightRef.current) return;

    deleteInFlightRef.current = message.id;
    setDeleteState({ pendingMessageId: message.id, error: '' });
    setNotice('');
    try {
      await deleteAdminMessage(message.id);
      setSelectedMessage((current) => (current?.id === message.id ? null : current));
      setDeleteTarget(null);
      setNotice('Message deleted permanently.');
      await reload();
    } catch (requestError) {
      setDeleteState({
        pendingMessageId: null,
        error: getSafeMessageError(requestError, 'Message could not be deleted. Try again.'),
      });
    } finally {
      deleteInFlightRef.current = null;
      setDeleteState((current) => ({ ...current, pendingMessageId: null }));
    }
  };

  const filterOptions = [
    { value: 'all', label: 'All', count: stats.total },
    { value: 'unread', label: 'Unread', count: stats.unread },
    { value: 'read', label: 'Read', count: stats.read },
  ];
  const view = getMessagePageView({ isLoading, error, messages });
  const pagination = getMessagePaginationState(page, Math.max(1, totalPages));

  return (
    <>
      <AdminPageHeader
        eyebrow="Inbox"
        title="Messages"
        description="Review contact form messages and keep track of unread inquiries."
      />
      {notice && <AdminNotice onDismiss={() => setNotice('')}>{notice}</AdminNotice>}
      {actionState.actionError && (
        <AdminNotice type="error" onDismiss={() => setActionState(dismissMessageActionError)}>
          {actionState.actionError}
        </AdminNotice>
      )}

      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#0d1222] p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter messages by read status">
          {filterOptions.map((option) => (
            <button
              type="button"
              key={option.value}
              onClick={() => {
                setPage(1);
                setFilter(option.value);
              }}
              aria-pressed={filter === option.value}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${filter === option.value ? 'bg-indigo-400/[0.12] text-indigo-200' : 'text-slate-500 hover:bg-white/[0.04] hover:text-slate-200'}`}
            >
              {option.label}<span className="text-[10px] opacity-70">{option.count}</span>
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">Newest messages first</span>
      </div>

      {view === 'loading' ? (
        <AdminLoadingState label="Loading messages..." />
      ) : view === 'error' ? (
        <AdminNotice type="error">
          {error}
          <button type="button" onClick={() => void reload()} className="ml-2 underline">Retry</button>
        </AdminNotice>
      ) : view === 'empty' ? (
        <AdminEmptyState
          title={filter === 'all' ? 'Your inbox is clear' : `No ${filter} messages`}
          description="Contact form messages will appear here."
          icon={MessageSquareText}
        />
      ) : (
        <>
          <section aria-label="Contact messages" className="space-y-3">
            {messages.map((message) => (
              <article
                key={message.id}
                className={`rounded-2xl border bg-[#0d1222] p-4 transition sm:p-5 ${message.isRead ? 'border-white/[0.07]' : 'border-indigo-400/[0.18] bg-gradient-to-r from-indigo-400/[0.035] to-[#0d1222]'}`}
              >
                <div className="flex items-start gap-3 sm:gap-4">
                  <span className={`mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${message.isRead ? 'bg-white/[0.05] text-slate-500' : 'bg-indigo-400/[0.12] text-indigo-200'}`}>
                    {message.isRead ? <MailOpen className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                  </span>
                  <button type="button" onClick={() => setSelectedMessage(message)} className="min-w-0 flex-1 text-left">
                    <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-start sm:gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-sm ${message.isRead ? 'font-medium text-slate-300' : 'font-semibold text-white'}`}>{message.name}</span>
                          {!message.isRead && <span className="rounded-full bg-indigo-400/[0.1] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-indigo-200">New</span>}
                        </div>
                        <span className="mt-1 block break-all text-xs text-slate-500">{message.email}</span>
                      </div>
                      <time className="shrink-0 text-[10px] text-slate-600">{formatCreatedAt(message.createdAt)}</time>
                    </div>
                    <span className="mt-3 block truncate text-xs font-semibold text-slate-300">{message.subject}</span>
                    <span className="mt-1.5 block line-clamp-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-500">{message.message}</span>
                  </button>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-white/[0.05] pt-3">
                  <AdminButton
                    variant="ghost"
                    icon={message.isRead ? Mail : MailOpen}
                    className="min-h-9 px-2.5 text-[11px]"
                    disabled={actionState.pendingMessageId === message.id || deleteState.pendingMessageId === message.id}
                    onClick={() => void updateReadState(message)}
                  >
                    Mark {message.isRead ? 'unread' : 'read'}
                  </AdminButton>
                  <AdminButton
                    variant="danger"
                    icon={Trash2}
                    className="min-h-9 px-2.5 text-[11px]"
                    disabled={Boolean(deleteState.pendingMessageId)}
                    onClick={() => openDeleteConfirmation(message)}
                  >
                    Delete
                  </AdminButton>
                </div>
              </article>
            ))}
          </section>

          <nav aria-label="Message pages" className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0d1222] px-3 py-2">
            <AdminButton
              variant="secondary"
              icon={ChevronLeft}
              disabled={!pagination.canPrevious || isLoading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </AdminButton>
            <span className="text-xs text-slate-400">Page {page} of {Math.max(1, totalPages)}</span>
            <AdminButton
              variant="secondary"
              icon={ChevronRight}
              disabled={!pagination.canNext || isLoading}
              onClick={() => setPage((current) => Math.min(Math.max(1, totalPages), current + 1))}
            >
              Next
            </AdminButton>
          </nav>
        </>
      )}

      {selectedMessage && (
        <MessageDetails
          message={selectedMessage}
          pending={actionState.pendingMessageId === selectedMessage.id}
          actionError={actionState.actionError}
          onDismissActionError={() => setActionState(dismissMessageActionError)}
          onClose={() => setSelectedMessage(null)}
          onToggleRead={() => void updateReadState(selectedMessage)}
        />
      )}
      {deleteTarget && (
        <DeleteMessageConfirmation
          message={deleteTarget}
          pending={deleteState.pendingMessageId === deleteTarget.id}
          error={deleteState.error}
          onClose={closeDeleteConfirmation}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </>
  );
}
