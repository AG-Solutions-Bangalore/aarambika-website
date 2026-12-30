/**
 * Shared HTTP layer for the Aarambika website and CRM.
 *
 * Base URL: https://aarambika.com/crmapi/public/api
 * Override per environment with VITE_API_BASE_URL.
 */

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://aarambika.com/crmapi/public/api'
).replace(/\/+$/, '');

export type ApiErrorPayload = {
  message?: string;
  error?: string;
  errors?: Record<string, string[] | string>;
  [key: string]: unknown;
};

export class ApiError extends Error {
  status?: number;
  errors?: Record<string, string[] | string>;
  payload?: unknown;

  constructor(message: string, status?: number, errors?: Record<string, string[] | string>, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.payload = payload;
  }
}

export type RequestOptions = {
  method?: string;
  body?: BodyInit | Record<string, unknown> | null;
  token?: string | null;
  signal?: AbortSignal;
};

function errorMessage(data: ApiErrorPayload | null, status: number): string {
  if (typeof data?.message === 'string' && data.message.trim()) return data.message;
  if (typeof data?.error === 'string' && data.error.trim()) return data.error;
  if (data?.errors && typeof data.errors === 'object') {
    const first = Object.values(data.errors)[0];
    if (Array.isArray(first) && first[0]) return String(first[0]);
    if (typeof first === 'string' && first) return first;
  }
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 404) return 'The requested record could not be found.';
  if (status === 422) return 'Please check the highlighted details and try again.';
  if (status >= 500) return 'The server could not complete the request. Please try again.';
  return 'Something went wrong. Please try again.';
}

/** Core fetch wrapper. JSON is used for plain objects and FormData is sent as-is. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined && options.body !== null) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const url = `${API_BASE_URL}/${path.replace(/^\/+/, '')}`;
  let response: Response;
  try {
    response = await fetch(url, { method, headers, body, signal: options.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('Unable to reach the Aarambika server. Check your connection and try again.');
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = (data && typeof data === 'object' ? data : null) as ApiErrorPayload | null;
    throw new ApiError(errorMessage(payload, response.status), response.status, payload?.errors, data);
  }

  return data as T;
}

/* -------------------------------------------------------------------------- */
/* Shared response helpers                                                     */
/* -------------------------------------------------------------------------- */

export type ImageUrlEntry = { image_for?: string; image_url?: string };
export type PaginationMeta = {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
  from: number | null;
  to: number | null;
};

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Find the first array of records in a typical Laravel resource/paginator envelope. */
export function extractList<T = Record<string, unknown>>(response: unknown, keys: string[] = []): T[] {
  if (Array.isArray(response)) return response as T[];
  const root = asRecord(response);
  if (!root) return [];

  const data = root.data;
  if (Array.isArray(data)) return data as T[];
  const dataObj = asRecord(data);
  if (dataObj) {
    if (Array.isArray(dataObj.data)) return dataObj.data as T[];
    for (const key of keys) {
      if (Array.isArray(dataObj[key])) return dataObj[key] as T[];
      const nested = asRecord(dataObj[key]);
      if (nested && Array.isArray(nested.data)) return nested.data as T[];
    }
  }
  for (const key of keys) {
    if (Array.isArray(root[key])) return root[key] as T[];
    const nested = asRecord(root[key]);
    if (nested) {
      if (Array.isArray(nested.data)) return nested.data as T[];
      if (Array.isArray(nested.items)) return nested.items as T[];
      for (const inner of keys) {
        if (Array.isArray(nested[inner])) return nested[inner] as T[];
      }
    }
  }
  return [];
}

/** Find the most likely single object in a response. */
export function extractRecord<T = Record<string, unknown>>(response: unknown, keys: string[] = []): T | null {
  const root = asRecord(response);
  if (!root) return null;
  if ('id' in root && !('data' in root && asRecord(root.data)?.id !== undefined)) return root as T;
  const data = root.data;
  if (Array.isArray(data)) return (data[0] as T) ?? null;
  const dataObj = asRecord(data);
  if (dataObj) {
    if ('id' in dataObj) return dataObj as T;
    for (const key of keys) {
      const candidate = asRecord(dataObj[key]);
      if (candidate) return candidate as T;
    }
  }
  for (const key of keys) {
    const candidate = asRecord(root[key]);
    if (candidate) {
      const nested = asRecord(candidate.data);
      return (nested && 'id' in nested ? nested : candidate) as T;
    }
  }
  return null;
}

export function extractPagination(response: unknown, fallbackCount: number): PaginationMeta {
  const root = asRecord(response);
  const dataObj = asRecord(root?.data);
  let meta = dataObj && ('current_page' in dataObj || 'last_page' in dataObj)
    ? dataObj
    : root && ('current_page' in root || 'last_page' in root)
      ? root
      : null;
  if (!meta && dataObj) {
    const nested = asRecord(dataObj.data);
    if (nested && ('current_page' in nested || 'last_page' in nested)) meta = nested;
  }
  const num = (value: unknown, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) && value !== null && value !== undefined && value !== '' ? n : fallback;
  };
  const total = num(meta?.total, fallbackCount);
  const perPage = Math.max(1, num(meta?.per_page, Math.max(fallbackCount, 10)));
  const currentPage = Math.max(1, num(meta?.current_page, 1));
  const lastPage = Math.max(1, num(meta?.last_page, Math.max(1, Math.ceil(total / perPage))));
  const fromRaw = meta?.from;
  const toRaw = meta?.to;
  return {
    currentPage,
    lastPage,
    perPage,
    total,
    from: fromRaw === null || fromRaw === undefined ? (total ? (currentPage - 1) * perPage + 1 : null) : num(fromRaw, 0),
    to: toRaw === null || toRaw === undefined ? (total ? Math.min(currentPage * perPage, total) : null) : num(toRaw, 0),
  };
}

/** Capture the per-entity image directories returned by the backend. */
const imageBases: Record<string, string> = {};

export function captureImageUrls(response: unknown) {
  const root = asRecord(response);
  const entries = root?.image_url;
  if (!Array.isArray(entries)) return;
  for (const entry of entries) {
    const item = asRecord(entry);
    const key = typeof item?.image_for === 'string' ? item.image_for : '';
    const base = typeof item?.image_url === 'string' ? item.image_url : '';
    if (key && base) imageBases[key] = base.endsWith('/') ? base : base + '/';
  }
}

const FALLBACK_IMAGE_BASES: Record<string, string> = {
  Hall: 'https://aarambika.com/crmapi/public/assets/images/hall_images/',
  Function: 'https://aarambika.com/crmapi/public/assets/images/function_images/',
  Company: 'https://aarambika.com/crmapi/public/assets/images/company_images/',
  Blog: 'https://aarambika.com/crmapi/public/assets/images/blog_images/',
  Client: 'https://aarambika.com/crmapi/public/assets/images/client_images/',
  'No Image': 'https://aarambika.com/crmapi/public/assets/images/no_image.jpg',
};

export function getImageBase(kind: string): string {
  return imageBases[kind] || FALLBACK_IMAGE_BASES[kind] || FALLBACK_IMAGE_BASES['No Image'];
}

/** Resolve a backend filename or relative path against its entity directory. */
export function resolveImageUrl(
  file: unknown,
  kind: string,
  fallback = '',
): string {
  if (file instanceof File || file instanceof Blob) return fallback;
  const value = typeof file === 'string' ? file.trim() : '';
  if (!value) return fallback;
  if (/^(https?:)?\/\//i.test(value) || value.startsWith('data:') || value.startsWith('blob:')) {
    return value.startsWith('//') ? 'https:' + value : value;
  }
  if (value.startsWith('/')) return value;
  const base = getImageBase(kind);
  return base + value.replace(/^\/+/, '');
}

export function noImageUrl(): string {
  return FALLBACK_IMAGE_BASES['No Image'];
}

/* -------------------------------------------------------------------------- */
/* Public website API                                                          */
/* -------------------------------------------------------------------------- */

export type Company = {
  company_name: string;
  company_email?: string | null;
  company_mobile_no?: string | null;
  company_landline_no?: string | null;
  company_address?: string | null;
  company_place?: string | null;
  company_logo?: string | null;
  company_short?: string | null;
};

export type SitemapEntry = {
  id: number;
  page_two_url: string;
  page_two_name: string;
  page_two_type?: string;
  page_two_priority?: string;
  page_two_status: string;
};

export type SitemapResponse = {
  data: SitemapEntry[];
  blog?: unknown[];
};

export type HallImage = {
  id?: number;
  hall_id?: number;
  hall_images: string;
  hall_images_sort_order: number | string;
  hall_images_status?: string;
};

export type Hall = {
  id: number;
  hall: string;
  hall_status: string;
  images?: HallImage[];
};

export type FunctionImage = {
  id?: number;
  functions_id?: number;
  functions_images: string;
  functions_images_sort_order: number | string;
  functions_images_status?: string;
};

export type FunctionItem = {
  id: number;
  functions: string;
  functions_status: string;
  images?: FunctionImage[];
};

export function sortByOrder<T extends { hall_images_sort_order?: number | string; functions_images_sort_order?: number | string }>(images: T[] = []): T[] {
  return [...images].sort((a, b) => {
    const ao = Number(a.hall_images_sort_order ?? a.functions_images_sort_order ?? 0);
    const bo = Number(b.hall_images_sort_order ?? b.functions_images_sort_order ?? 0);
    return ao - bo;
  });
}

export function hallCover(hall: Hall | null | undefined, fallback = ''): string {
  if (!hall) return fallback;
  const image = sortByOrder(hall.images)
    .find(item => String(item.hall_images_status ?? 'Active').toLowerCase() !== 'inactive');
  return resolveImageUrl(image?.hall_images, 'Hall', fallback);
}

export function functionCover(fn: FunctionItem | null | undefined, fallback = ''): string {
  if (!fn) return fallback;
  const image = sortByOrder(fn.images)
    .find(item => String(item.functions_images_status ?? 'Active').toLowerCase() !== 'inactive');
  return resolveImageUrl(image?.functions_images, 'Function', fallback);
}

export async function getPublicCompany(): Promise<Company | null> {
  const response = await apiRequest<unknown>('/getCompany');
  captureImageUrls(response);
  const root = asRecord(response);
  const record = extractRecord<Company>(response, ['company']);
  if (record?.company_name) return record;
  return asRecord(root?.data) as Company | null;
}

export async function getSitemap(): Promise<SitemapResponse> {
  const response = await apiRequest<unknown>('/getSitemap');
  const root = asRecord(response);
  const data = extractList<SitemapEntry>(response, ['pages', 'sitemap']);
  return { data, blog: Array.isArray(root?.blog) ? root.blog : [] };
}

export async function getActiveHalls(): Promise<Hall[]> {
  const response = await apiRequest<unknown>('/activeHalls');
  captureImageUrls(response);
  return extractList<Hall>(response, ['halls', 'hall']);
}

export async function getActiveFunctions(): Promise<FunctionItem[]> {
  const response = await apiRequest<unknown>('/activeFunctiions');
  captureImageUrls(response);
  return extractList<FunctionItem>(response, ['functions', 'function']);
}

export type EnquiryEnvelope = {
  code?: string | number;
  status?: boolean | string;
  success?: boolean | string;
  message?: string | null;
  errors?: Record<string, string[] | string>;
};

export function isSuccessEnvelope(res: unknown): boolean {
  const root = asRecord(res);
  if (!root) return false;
  const { code, status, success } = root;
  if (code === 200 || code === 201 || code === '200' || code === '201') return true;
  if (status === true || status === 'success' || status === 'successful' || status === 'ok') return true;
  if (success === true || success === 'true' || success === 'ok') return true;
  if (code !== undefined || status === false || success === false) return false;
  return true;
}

export type EnquiryPayload = {
  name: string;
  mobile: string;
  email?: string;
  service: string;
  message: string;
  from?: string;
};

/**
 * Website enquiries (including booking requests) are sent through the public
 * createEnquiry endpoint, using the same form-data keys as the VV Studio site.
 */
export async function createWebsiteEnquiry(payload: EnquiryPayload): Promise<EnquiryEnvelope> {
  const form = new FormData();
  form.append('enquiryFullName', payload.name);
  form.append('enquiryMobile', payload.mobile);
  form.append('enquiryEmail', payload.email || '');
  form.append('enquiryService', payload.service);
  form.append('enquiryMessage', payload.message);
  form.append('enquiryFrom', payload.from || 'website');

  const response = await apiRequest<EnquiryEnvelope>('/createEnquiry', { method: 'POST', body: form });
  if (!isSuccessEnvelope(response)) {
    const errors = response.errors;
    let message = typeof response.message === 'string' && response.message ? response.message : '';
    if (!message && errors) {
      const first = Object.values(errors)[0];
      message = Array.isArray(first) ? first[0] || '' : first || '';
    }
    throw new ApiError(message || 'We could not submit your request. Please try again.', undefined, errors, response);
  }
  return response;
}
