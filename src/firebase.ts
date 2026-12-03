import type { SavedSubmission } from './data';

export type OrvyaUser = {
  name: string;
  email: string;
  createdAt?: string;
};

export async function apiLogin(
  email: string,
  password: string
): Promise<{ user?: OrvyaUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) return { error: data.error || 'Login failed.' };
    return { user: data.user };
  } catch {
    return { error: 'Cannot reach auth server. Please ensure auth server is running.' };
  }
}

export async function apiSignup(payload: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<{ user?: OrvyaUser; error?: string }> {
  try {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return { error: data.error || 'Signup failed.' };
    return { user: data.user };
  } catch {
    return { error: 'Cannot reach auth server. Please ensure auth server is running.' };
  }
}

export async function apiGetCurrentUser(): Promise<OrvyaUser | null> {
  try {
    const res = await fetch('/api/auth/me', { credentials: 'include' });
    if (!res.ok) return null;
    const data = await res.json();
    return data.user || null;
  } catch {
    return null;
  }
}

export async function apiLogout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
  } catch {
    // ignore
  }
}

export async function fetchSubmissionsFromFirebase(): Promise<{
  items: SavedSubmission[];
  ok: boolean;
  error?: string;
}> {
  try {
    const res = await fetch('/api/submissions', { credentials: 'include' });
    if (!res.ok) {
      return { items: [], ok: false, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { items: data.items || [], ok: true };
  } catch (err) {
    return { items: [], ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function syncSubmissionToFirebase(
  submission: SavedSubmission
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/submissions/${encodeURIComponent(submission.refId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(submission),
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function deleteSubmissionFromFirebase(
  refId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/submissions/${encodeURIComponent(refId)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    return { ok: res.ok, error: res.ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function clearSubmissionsFromFirebase(): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch('/api/submissions', {
      method: 'DELETE',
      credentials: 'include',
    });
    return { ok: res.ok, error: res.ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function apiAiChat(payload: {
  message: string;
  lang: string;
  activeFormId?: string;
  activeField?: string;
  formContext?: { docs?: string[]; fieldHint?: string; fieldRule?: string };
}): Promise<{
  reply: string;
  action?: { type: 'open_form' | 'open_settings'; formId?: string };
  detectedLanguage?: string;
  detectedLanguages?: string[];
  isMixed?: boolean;
  detectionLabel?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) return { reply: '', error: data.error || 'AI chat unavailable' };
    return data;
  } catch {
    return { reply: '', error: 'Cannot reach AI assistant server.' };
  }
}

export async function apiExtractField(
  payload: {
    transcript: string;
    field: string;
    fieldLabel: string;
    fieldHint?: string;
    fieldRule?: string;
    lang: string;
    formTitle?: string;
  },
  signal?: AbortSignal
): Promise<{
  status: 'extracted' | 'ambiguous' | 'invalid';
  extractedValue: string;
  confidence?: number;
  followUpQuestion?: string;
  reason?: string;
  source?: string;
  detectedLanguage?: string;
  detectedLanguages?: string[];
  isMixed?: boolean;
  detectionLabel?: string;
}> {
  try {
    const res = await fetch('/api/ai/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      signal,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        status: 'invalid',
        extractedValue: '',
        followUpQuestion: 'Could not reach extraction service. Please type or try again.',
      };
    }
    return await res.json();
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { status: 'ambiguous', extractedValue: '' };
    }
    return {
      status: 'invalid',
      extractedValue: '',
      followUpQuestion: 'Network error while extracting. Please check connection.',
    };
  }
}
