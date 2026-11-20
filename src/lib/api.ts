import axios from 'axios';

const BASE_URL =
  typeof window === 'undefined'
    ? (process.env.BACKEND_URL ?? 'http://localhost:3001')
    : (process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001');

export const api = axios.create({ baseURL: BASE_URL });

export interface Template {
  id: number;
  name: string;
  description: string;
  category: string;
  content: string;
  createdAt: string;
}

export interface TemplatePayload {
  name: string;
  description?: string;
  category?: string;
  content?: string;
}

export async function getTemplates(): Promise<Template[]> {
  const { data } = await api.get<{ templates: Template[] }>('/api/templates');
  return data.templates;
}

export async function getTemplate(id: number): Promise<Template> {
  const { data } = await api.get<Template>(`/api/templates/${id}`);
  return data;
}

export async function createTemplate(payload: TemplatePayload): Promise<Template> {
  const { data } = await api.post<Template>('/api/templates', payload);
  return data;
}

export async function updateTemplate(
  id: number,
  payload: Partial<TemplatePayload>
): Promise<Template> {
  const { data } = await api.put<Template>(`/api/templates/${id}`, payload);
  return data;
}

export async function deleteTemplate(id: number): Promise<void> {
  await api.delete(`/api/templates/${id}`);
}

export async function exportContent(payload: {
  html: string;
  css?: string;
  metadata?: Record<string, unknown>;
}): Promise<{ success: boolean; exportId: number }> {
  const { data } = await api.post('/api/export', payload);
  return data;
}
