export const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8000';

export const API_ENDPOINTS = {
  GENERATE: `${API_BASE_URL}/generate`,
  GENERATE_STREAM: `${API_BASE_URL}/generate-stream`,
  UPLOAD_SOURCE: `${API_BASE_URL}/upload-source`,
  ASK_PANEL: `${API_BASE_URL}/ask-panel`,
  GENERATE_QUIZ: `${API_BASE_URL}/generate-quiz`,
  LINKEDIN_STATUS: `${API_BASE_URL}/auth/linkedin/status`,
  LINKEDIN_LOGIN: `${API_BASE_URL}/auth/linkedin/login`,
  LINKEDIN_POST_PANEL: `${API_BASE_URL}/linkedin/post-panel`,
  LINKEDIN_POST_CAROUSEL: `${API_BASE_URL}/linkedin/post-carousel`,
  GENERATE_LINKEDIN_COPY: `${API_BASE_URL}/generate-linkedin-copy`,
  TRANSLATE_COMIC: `${API_BASE_URL}/translate-comic`,
  TRANSLATE_QUIZ: `${API_BASE_URL}/translate-quiz`,
};

// CSRF guard: the backend rejects state-changing LinkedIn requests without this header.
export const CLIENT_HEADER_NAME = 'X-ExplainIT-Client';
export const CLIENT_HEADER_VALUE = 'web';
export const CLIENT_HEADERS = { [CLIENT_HEADER_NAME]: CLIENT_HEADER_VALUE };

// Extracts a human-readable error from a failed response ({detail} | {error} | {message}).
export async function readErrorDetail(response) {
  try {
    const data = await response.json();
    const detail = data?.detail ?? data?.error ?? data?.message;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg; // FastAPI validation errors
  } catch {
    // body was not JSON
  }
  return '';
}
