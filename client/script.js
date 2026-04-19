const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');
const sessionList = document.getElementById('session-list');
const newSessionButton = document.getElementById('new-session-button');
const themeToggle = document.getElementById('theme-toggle');
const themeToggleLabel = themeToggle?.querySelector('.theme-toggle-label');
const themeToggleIcon = themeToggle?.querySelector('.theme-toggle-icon');
const API_URL = 'http://localhost:4000/api/chat';
const SESSIONS_KEY = 'gemini-chatbot-sessions';
const ACTIVE_SESSION_KEY = 'gemini-chatbot-active-session-id';
const THEME_KEY = 'gemini-chatbot-theme';

let sessions = loadSessions();
let activeSessionId = localStorage.getItem(ACTIVE_SESSION_KEY);
let isSending = false;

ensureActiveSession();
renderSessions();
renderActiveSessionMessages();
syncThemeToggle();

themeToggle?.addEventListener('click', function () {
  const nextTheme = getCurrentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = nextTheme;
  localStorage.setItem(THEME_KEY, nextTheme);
  syncThemeToggle();
});

newSessionButton?.addEventListener('click', function () {
  createSession();
});

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  const userMessage = input.value.trim();
  if (!userMessage || isSending) return;

  const session = getActiveSession();
  if (!session) return;

  addMessageToSession(session.id, 'user', userMessage);
  appendMessage('user', userMessage);
  input.value = '';
  setFormDisabled(true);

  const loadingMessage = appendMessage('bot', 'Gemini sedang berpikir...');

  try {
    isSending = true;

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        conversationId: session.conversationId,
        message: userMessage,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || 'Failed to send message.');
    }

    if (data.conversationId) {
      updateSession(session.id, {
        conversationId: data.conversationId,
      });
    }

    addMessageToSession(session.id, 'bot', data.result);
    loadingMessage.textContent = data.result;
  } catch (error) {
    addMessageToSession(session.id, 'bot', `Error: ${error.message}`);
    loadingMessage.textContent = `Error: ${error.message}`;
  } finally {
    isSending = false;
    setFormDisabled(false);
    input.focus();
  }
});

function appendMessage(sender, text) {
  const messageRow = document.createElement('div');
  messageRow.classList.add('message-row', sender);

  const avatar = document.createElement('div');
  avatar.classList.add('avatar', sender);
  avatar.setAttribute('aria-hidden', 'true');
  avatar.textContent = sender === 'user' ? 'You' : 'AI';

  const msg = document.createElement('div');
  msg.classList.add('message', sender);
  msg.textContent = text;

  messageRow.appendChild(avatar);
  messageRow.appendChild(msg);
  chatBox.appendChild(messageRow);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg;
}

function setFormDisabled(disabled) {
  input.disabled = disabled;
  const button = form.querySelector('button[type="submit"]');
  button.disabled = disabled;
  if (newSessionButton) {
    newSessionButton.disabled = disabled;
  }
}

function getCurrentTheme() {
  return document.documentElement.dataset.theme || 'light';
}

function syncThemeToggle() {
  if (!themeToggle || !themeToggleLabel || !themeToggleIcon) return;

  const theme = getCurrentTheme();
  const isDarkMode = theme === 'dark';

  themeToggle.setAttribute('aria-pressed', String(isDarkMode));
  themeToggleLabel.textContent = isDarkMode ? 'Dark Mode' : 'Light Mode';
  themeToggleIcon.textContent = isDarkMode ? 'Moon' : 'Sun';
}

function loadSessions() {
  try {
    const storedSessions = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]');
    return Array.isArray(storedSessions) ? storedSessions : [];
  } catch (error) {
    return [];
  }
}

function saveSessions() {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
}

function ensureActiveSession() {
  if (!sessions.length) {
    const session = buildSession();
    sessions = [session];
    activeSessionId = session.id;
    persistActiveSession();
    saveSessions();
    return;
  }

  const existingSession = sessions.find(({ id }) => id === activeSessionId);
  if (!existingSession) {
    activeSessionId = sessions[0].id;
    persistActiveSession();
  }
}

function createSession() {
  const session = buildSession();
  sessions.unshift(session);
  activeSessionId = session.id;
  persistActiveSession();
  saveSessions();
  renderSessions();
  renderActiveSessionMessages();
  input.focus();
}

function buildSession() {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: 'New Chat',
    conversationId: null,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

function getActiveSession() {
  return sessions.find(({ id }) => id === activeSessionId) || null;
}

function updateSession(sessionId, updates) {
  sessions = sessions.map((session) => {
    if (session.id !== sessionId) return session;

    return {
      ...session,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
  });

  sortSessions();
  saveSessions();
  renderSessions();
}

function addMessageToSession(sessionId, sender, text) {
  sessions = sessions.map((session) => {
    if (session.id !== sessionId) return session;

    const messages = [...session.messages, { sender, text }];
    const nextTitle =
      session.title === 'New Chat' && sender === 'user'
        ? text.slice(0, 36) || 'New Chat'
        : session.title;

    return {
      ...session,
      title: nextTitle,
      messages,
      updatedAt: new Date().toISOString(),
    };
  });

  sortSessions();
  saveSessions();
  renderSessions();
}

function sortSessions() {
  sessions.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

function persistActiveSession() {
  localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId);
}

function renderSessions() {
  if (!sessionList) return;

  sessionList.innerHTML = '';

  if (!sessions.length) {
    const emptyState = document.createElement('button');
    emptyState.type = 'button';
    emptyState.className = 'session-item empty';
    emptyState.textContent = 'No saved sessions yet.';
    sessionList.appendChild(emptyState);
    return;
  }

  sessions.forEach((session) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `session-item${session.id === activeSessionId ? ' active' : ''}`;
    item.innerHTML = `
      <span class="session-title">${escapeHtml(session.title)}</span>
      <span class="session-meta">${formatSessionMeta(session)}</span>
    `;
    item.addEventListener('click', function () {
      switchSession(session.id);
    });
    sessionList.appendChild(item);
  });
}

function switchSession(sessionId) {
  if (isSending || sessionId === activeSessionId) return;

  activeSessionId = sessionId;
  persistActiveSession();
  renderSessions();
  renderActiveSessionMessages();
  input.focus();
}

function renderActiveSessionMessages() {
  const session = getActiveSession();
  chatBox.innerHTML = '';

  if (!session) return;

  session.messages.forEach(({ sender, text }) => {
    appendMessage(sender, text);
  });
}

function formatSessionMeta(session) {
  const messageCount = session.messages.length;
  const messageLabel = messageCount === 1 ? '1 message' : `${messageCount} messages`;
  const updatedAt = new Date(session.updatedAt).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return `${messageLabel} - ${updatedAt}`;
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
