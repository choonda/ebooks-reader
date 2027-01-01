import {
  detectFormatFromFilename,
  MAX_BOOK_FILE_BYTES,
} from '@/lib/books/upload-validation';
import type { BookFormat } from '@/types/domain';

export const GOOGLE_DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GOOGLE_PICKER_ALLOWED_MIMES = 'application/epub+zip,application/pdf';

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GAPI_SCRIPT_URL = 'https://apis.google.com/js/api.js';

export interface GoogleDrivePublicConfig {
  clientId: string;
  apiKey: string;
  appId: string | null;
}

export interface PickedDriveDocument {
  id: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
}

export interface PickedDriveBookResult {
  file: File;
  driveFileId: string;
  format: BookFormat;
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleRuntime {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (resp: TokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => {
        requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
      };
    };
  };
  picker?: {
    Action: { PICKED: string; CANCEL: string };
    ViewId: { DOCS: string };
    DocsView: new (viewId: string) => {
      setMimeTypes: (mimes: string) => unknown;
      setIncludeFolders: (include: boolean) => unknown;
      setSelectFolderEnabled: (enabled: boolean) => unknown;
    };
    PickerBuilder: new () => {
      addView: (view: unknown) => unknown;
      setOAuthToken: (token: string) => unknown;
      setDeveloperKey: (key: string) => unknown;
      setOrigin: (origin: string) => unknown;
      setAppId: (appId: string) => unknown;
      setLocale: (locale: string) => unknown;
      setCallback: (
        cb: (data: { action: string; docs?: PickedDriveDocument[] }) => void
      ) => unknown;
      build: () => { setVisible: (visible: boolean) => void };
    };
  };
}

interface GapiRuntime {
  load: (
    api: string,
    opts: { callback: () => void; onerror?: () => void }
  ) => void;
}

declare global {
  interface Window {
    google?: GoogleRuntime;
    gapi?: GapiRuntime;
  }
}

const loadedScripts = new Map<string, Promise<void>>();
let cachedToken: { token: string; expiresAt: number } | null = null;

/**
 * Extracts the numeric Google Cloud project number (App ID) from a standard
 * OAuth 2.0 Web Client ID (`<projectNumber>-<hash>.apps.googleusercontent.com`).
 * Setting `setAppId` on PickerBuilder is required for `drive.file` read access.
 */
export function extractGoogleAppIdFromClientId(clientId: string): string | null {
  const match = clientId.trim().match(/^(\d+)-/);
  return match ? match[1] : null;
}

/**
 * Reads public Google Drive Picker configuration from env.
 * Note: Client code MUST access `process.env.NEXT_PUBLIC_*` statically so
 * Next.js inlines the values into the browser bundle.
 */
export function getGoogleDrivePublicConfig(overrides?: {
  clientId?: string;
  apiKey?: string;
  appId?: string;
}): GoogleDrivePublicConfig | null {
  const clientId = (
    overrides?.clientId ??
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ??
    ''
  ).trim();
  const apiKey = (
    overrides?.apiKey ??
    process.env.NEXT_PUBLIC_GOOGLE_API_KEY ??
    ''
  ).trim();
  const explicitAppId = (
    overrides?.appId ??
    process.env.NEXT_PUBLIC_GOOGLE_APP_ID ??
    ''
  ).trim();

  if (!clientId || !apiKey) {
    return null;
  }

  return {
    clientId,
    apiKey,
    appId: explicitAppId || extractGoogleAppIdFromClientId(clientId),
  };
}

export function detectFormatFromDriveDoc(doc: PickedDriveDocument): BookFormat | null {
  const byName = detectFormatFromFilename(doc.name || '');
  if (byName) return byName;

  const mime = (doc.mimeType ?? '').toLowerCase();
  if (mime.includes('application/epub+zip') || mime.includes('epub')) {
    return 'epub';
  }
  if (mime.includes('application/pdf')) {
    return 'pdf';
  }
  return null;
}

export function normalizePickedDriveFilename(
  rawName: string,
  format: BookFormat
): string {
  const trimmed = rawName.trim() || `google-drive-book.${format}`;
  const lower = trimmed.toLowerCase();
  const expectedExt = `.${format}`;
  if (lower.endsWith(expectedExt)) {
    return trimmed;
  }
  return `${trimmed}${expectedExt}`;
}

export function validatePickedDriveDoc(
  doc: PickedDriveDocument
): { ok: true; format: BookFormat; filename: string } | { ok: false; reason: 'unsupported' | 'too_large' } {
  const format = detectFormatFromDriveDoc(doc);
  if (!format) {
    return { ok: false, reason: 'unsupported' };
  }

  if (typeof doc.sizeBytes === 'number' && doc.sizeBytes > MAX_BOOK_FILE_BYTES) {
    return { ok: false, reason: 'too_large' };
  }

  return {
    ok: true,
    format,
    filename: normalizePickedDriveFilename(doc.name, format),
  };
}

export function buildDriveMediaDownloadUrl(fileId: string): string {
  return `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
}

export async function downloadDriveFileAsFile(
  doc: PickedDriveDocument,
  accessToken: string,
  fetchFn: typeof fetch = fetch
): Promise<PickedDriveBookResult> {
  const validation = validatePickedDriveDoc(doc);
  if (!validation.ok) {
    throw new Error(
      validation.reason === 'too_large' ? 'DRIVE_FILE_TOO_LARGE' : 'DRIVE_UNSUPPORTED_FORMAT'
    );
  }

  const res = await fetchFn(buildDriveMediaDownloadUrl(doc.id), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401 || res.status === 403) {
    cachedToken = null;
    throw new Error('DRIVE_AUTH_FAILED');
  }

  if (!res.ok) {
    throw new Error('DRIVE_DOWNLOAD_FAILED');
  }

  const blob = await res.blob();
  if (blob.size <= 0 || blob.size > MAX_BOOK_FILE_BYTES) {
    throw new Error('DRIVE_FILE_TOO_LARGE');
  }

  const mime =
    validation.format === 'epub' ? 'application/epub+zip' : 'application/pdf';
  const file = new File([blob], validation.filename, { type: mime });

  return {
    file,
    driveFileId: doc.id,
    format: validation.format,
  };
}

function loadExternalScript(src: string): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Picker is only available in the browser.'));
  }

  const existing = loadedScripts.get(src);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const existingTag = document.querySelector(`script[src="${src}"]`);
    if (existingTag) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadedScripts.delete(src);
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(script);
  });

  loadedScripts.set(src, promise);
  return promise;
}

async function ensureGooglePickerLoaded(): Promise<void> {
  await Promise.all([
    loadExternalScript(GIS_SCRIPT_URL),
    loadExternalScript(GAPI_SCRIPT_URL),
  ]);

  if (window.google?.picker) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    if (!window.gapi?.load) {
      reject(new Error('Google API loader unavailable.'));
      return;
    }
    window.gapi.load('picker', {
      callback: () => resolve(),
      onerror: () => reject(new Error('Failed to initialize Google Picker.')),
    });
  });
}

function requestDriveAccessToken(clientId: string): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return Promise.resolve(cachedToken.token);
  }

  return new Promise<string>((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('DRIVE_AUTH_FAILED'));
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_DRIVE_FILE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error('DRIVE_AUTH_FAILED'));
          return;
        }
        const expiresMs = Math.max(60, (resp.expires_in ?? 3600) - 60) * 1000;
        cachedToken = {
          token: resp.access_token,
          expiresAt: Date.now() + expiresMs,
        };
        resolve(resp.access_token);
      },
      error_callback: () => {
        reject(new Error('DRIVE_CANCELLED'));
      },
    });

    tokenClient.requestAccessToken({ prompt: '' });
  });
}

/**
 * Opens the Google Drive Picker modal filtered to EPUB & PDF files, returning
 * the picked document plus the active minimal-scope `drive.file` access token,
 * or `null` if the user cancels.
 */
export async function pickGoogleDriveBook(options: {
  config: GoogleDrivePublicConfig;
  locale: 'zh' | 'en';
}): Promise<{ doc: PickedDriveDocument; accessToken: string } | null> {
  await ensureGooglePickerLoaded();
  const accessToken = await requestDriveAccessToken(options.config.clientId);

  const pickerApi = window.google?.picker;
  if (!pickerApi) {
    throw new Error('DRIVE_DOWNLOAD_FAILED');
  }

  const docsView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
  docsView.setMimeTypes(GOOGLE_PICKER_ALLOWED_MIMES);
  docsView.setIncludeFolders(true);
  docsView.setSelectFolderEnabled(false);

  return new Promise<{ doc: PickedDriveDocument; accessToken: string } | null>(
    (resolve) => {
      const builder = new pickerApi.PickerBuilder();
      builder.addView(docsView);
      builder.setOAuthToken(accessToken);
      builder.setDeveloperKey(options.config.apiKey);
      builder.setOrigin(`${window.location.protocol}//${window.location.host}`);
      builder.setLocale(options.locale === 'zh' ? 'zh-CN' : 'en');
      if (options.config.appId) {
        builder.setAppId(options.config.appId);
      }
      builder.setCallback((data) => {
        if (data.action === pickerApi.Action.PICKED && data.docs?.[0]) {
          resolve({ doc: data.docs[0], accessToken });
        } else if (data.action === pickerApi.Action.CANCEL) {
          resolve(null);
        }
      });

      const picker = builder.build();
      picker.setVisible(true);
    }
  );
}
