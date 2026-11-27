/**
 * GapFinder AI REST API client with JWT token persistence.
 */

const TOKEN_KEY = 'gapfinder_token';
const USER_KEY = 'gapfinder_user';
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveAuthSession(token, user) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Storage restricted
  }
}

export function clearAuthSession() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    // Storage restricted
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const res = await fetch(url, { ...options, headers });
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    const txt = await res.text();
    data = { detail: txt };
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (res.status === 413) {
      message = 'Upload exceeds serverless request limit (4.5 MB). Please retry PDF upload or split large text files.';
    } else if (typeof data?.detail === 'string') {
      message = data.detail;
    } else if (Array.isArray(data?.detail)) {
      message = data.detail
        .map((item) => {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : '';
          return field && field !== 'body' ? `${field}: ${item.msg}` : item.msg || 'Invalid input';
        })
        .join(' • ');
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (name, email, password) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  me: () => request('/api/auth/me'),

  getRagStatus: () => request('/api/rag/status'),
  updateRagConfig: (geminiApiKey) =>
    request('/api/rag/config', {
      method: 'POST',
      body: JSON.stringify({ gemini_api_key: geminiApiKey }),
    }),

  listDocuments: () => request('/api/documents'),
  uploadDocuments: async (docType, files) => {
    const MAX_DIRECT_BYTES = 3 * 1024 * 1024;
    const fileList = Array.from(files || []);
    const smallFiles = [];
    const largePdfs = [];

    for (const f of fileList) {
      if (f.size > MAX_DIRECT_BYTES && /\.pdf$/i.test(f.name)) {
        largePdfs.push(f);
      } else {
        smallFiles.push(f);
      }
    }

    let lastResponse = { uploaded: [], topics: [] };
    const allUploaded = [];

    if (smallFiles.length > 0) {
      const totalSmallBytes = smallFiles.reduce((sum, f) => sum + (f.size || 0), 0);
      if (totalSmallBytes <= MAX_DIRECT_BYTES) {
        const formData = new FormData();
        formData.append('doc_type', docType);
        for (const f of smallFiles) {
          formData.append('files', f);
        }
        lastResponse = await request('/api/documents/upload', {
          method: 'POST',
          body: formData,
        });
        allUploaded.push(...(lastResponse.uploaded || []));
      } else {
        for (const f of smallFiles) {
          const formData = new FormData();
          formData.append('doc_type', docType);
          formData.append('files', f);
          lastResponse = await request('/api/documents/upload', {
            method: 'POST',
            body: formData,
          });
          allUploaded.push(...(lastResponse.uploaded || []));
        }
      }
    }

    if (largePdfs.length > 0) {
      const { extractPdfPagesClient } = await import('./utils/pdfClientExtract');
      for (const pdfFile of largePdfs) {
        const parsed = await extractPdfPagesClient(pdfFile);
        lastResponse = await request('/api/documents/ingest-pages', {
          method: 'POST',
          body: JSON.stringify({
            doc_type: docType,
            documents: [parsed],
          }),
        });
        allUploaded.push(...(lastResponse.uploaded || []));
      }
    }

    return {
      uploaded: allUploaded,
      topics: lastResponse.topics || [],
    };
  },
  getDocumentChunks: (docId) => request(`/api/documents/${docId}/chunks`),
  updateDocumentsCategory: (documentIds, docType) =>
    request('/api/documents/category', {
      method: 'PATCH',
      body: JSON.stringify({ document_ids: documentIds, doc_type: docType }),
    }),
  deleteDocument: (docId) => request(`/api/documents/${docId}`, { method: 'DELETE' }),
  resetWorkspace: () => request('/api/documents/reset/all', { method: 'DELETE' }),

  buildTopics: (documentIds = null) =>
    request('/api/topics/build', {
      method: 'POST',
      body: JSON.stringify({ document_ids: documentIds }),
    }),
  listTopics: () => request('/api/topics'),

  generateQuiz: (payload) =>
    request('/api/quiz/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listQuizAttempts: () => request('/api/quiz/attempts'),
  getQuizAttempt: (attemptId) => request(`/api/quiz/attempts/${attemptId}`),
  submitQuiz: (attemptId, answers) =>
    request(`/api/quiz/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),

  getGapReport: () => request('/api/gap-report'),
  generateRevisionPlan: (daysAvailable, hoursPerDay) =>
    request('/api/revision-plan/generate', {
      method: 'POST',
      body: JSON.stringify({ days_available: daysAvailable, hours_per_day: hoursPerDay }),
    }),
  getLatestRevisionPlan: () => request('/api/revision-plan/latest'),

  explainTopic: ({ topicId, topicTitle, question }) =>
    request('/api/chat/explain', {
      method: 'POST',
      body: JSON.stringify({
        topic_id: topicId ?? null,
        topic_title: topicTitle ?? null,
        question,
      }),
    }),

  getDashboard: () => request('/api/dashboard'),
};
