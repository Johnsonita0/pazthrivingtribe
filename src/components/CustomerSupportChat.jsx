import { useEffect, useRef, useState } from 'react';
import './CustomerSupportChat.css';

const welcomeMessage = {
  role: 'assistant',
  content: 'Hi, I’m Mentor Charles. I can help you find your next step, reflect on a goal, or learn more about PAZ. What would you like help with?'
};

export default function CustomerSupportChat() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('assistant');
  const [messages, setMessages] = useState([welcomeMessage]);
  const [draft, setDraft] = useState('');
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, open, view]);

  const sendMessage = async (event) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || sending) return;

    const history = messages
      .filter((item) => item.role === 'user' || item.role === 'assistant')
      .slice(-8)
      .map((item) => ({ role: item.role, content: item.content }));
    setMessages((current) => [...current, { role: 'user', content: message }]);
    setDraft('');
    setNotice('');
    setSending(true);

    try {
      const response = await fetch('/api/mentor-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history,
          pageContext: window.location.pathname
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Mentor Charles could not reply. Please try again.');
      if (typeof payload.message !== 'string' || !payload.message.trim()) {
        throw new Error('Mentor Charles could not create a reply. Please try again.');
      }
      setMessages((current) => [...current, { role: 'assistant', content: payload.message.trim() }]);
    } catch (error) {
      setNotice(error.message || 'Mentor Charles could not reply. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const contactSupport = async (event) => {
    event.preventDefault();
    setSending(true);
    setNotice('');
    try {
      const response = await fetch('/api/customer-support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to send your message.');
      setForm({ name: '', email: '', message: '' });
      setNotice('Message sent. Our support team has been notified by email.');
    } catch (error) {
      setNotice(error.message || 'Unable to send your message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mentor-chat-widget">
      {open && (
        <section className="mentor-chat-panel" aria-labelledby="mentor-chat-title">
          <header className="mentor-chat-header">
            <div className="mentor-chat-avatar" aria-hidden="true">MC</div>
            <div className="mentor-chat-heading">
              <h2 id="mentor-chat-title">Mentor Charles</h2>
              <p><span className="mentor-chat-online-dot" /> Here to help</p>
            </div>
            <button className="mentor-chat-close" type="button" onClick={() => setOpen(false)} aria-label="Close Mentor Charles chat">×</button>
          </header>

          <div className="mentor-chat-tabs" role="group" aria-label="Choose help type">
            <button type="button" aria-pressed={view === 'assistant'} className={view === 'assistant' ? 'is-active' : ''} onClick={() => { setView('assistant'); setNotice(''); }}>Ask Mentor Charles</button>
            <button type="button" aria-pressed={view === 'support'} className={view === 'support' ? 'is-active' : ''} onClick={() => { setView('support'); setNotice(''); }}>Contact our team</button>
          </div>

          <div className="mentor-chat-tab-panel">
            {view === 'assistant' ? (
              <>
                <div className="mentor-chat-messages" role="log" aria-label="Conversation with Mentor Charles" aria-live="polite">
                  {messages.map((item, index) => (
                    <p className={`mentor-chat-message ${item.role === 'user' ? 'from-user' : 'from-assistant'}`} key={`${item.role}-${index}`}>{item.content}</p>
                  ))}
                  {sending && <p className="mentor-chat-typing" role="status">Mentor Charles is thinking…</p>}
                  <div ref={messagesEndRef} />
                </div>
                <form className="mentor-chat-compose" onSubmit={sendMessage}>
                  <label className="mentor-chat-sr-only" htmlFor="mentor-chat-input">Your message</label>
                  <textarea id="mentor-chat-input" rows="2" maxLength={2000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask a question or share a goal…" disabled={sending} />
                  <button type="submit" disabled={sending || !draft.trim()} aria-label="Send message">{sending ? '…' : 'Send'}</button>
                </form>
                <p className="mentor-chat-disclaimer">AI support, not professional or emergency care. If someone is in immediate danger, contact local emergency services or a trusted professional.</p>
              </>
            ) : (
              <form className="mentor-support-form" onSubmit={contactSupport}>
                <p>Send a question or concern to the PAZ team. We’ll follow up by email.</p>
                <label>Your name<input required maxLength={120} autoComplete="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></label>
                <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} /></label>
                <label>Your message<textarea required rows="3" maxLength={4000} value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} /></label>
                <button type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send to PAZ support'}</button>
              </form>
            )}
            {notice && <p className={`mentor-chat-notice ${notice.startsWith('Message sent') ? 'is-success' : ''}`} role="alert">{notice}</p>}
          </div>
        </section>
      )}

      <button
        className="mentor-chat-launcher"
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={open ? 'Close Mentor Charles chat' : 'Open Mentor Charles chat'}
        aria-expanded={open}
        title="Chat with Mentor Charles"
      >
        <span className="mentor-chat-launcher-avatar" aria-hidden="true">MC</span>
        <span className="mentor-chat-launcher-copy"><strong>Need a hand?</strong><small>Mentor Charles is here</small></span>
        <span className="mentor-chat-launcher-status" aria-hidden="true" />
      </button>
    </div>
  );
}
