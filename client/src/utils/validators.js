import { z } from 'zod';

export const loginFormSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name cannot exceed 80 characters'),
  email: z.string().trim().min(1, 'Email is required').email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password cannot exceed 72 characters'),
});

export const monitorFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Monitor name must be at least 2 characters')
    .max(100, 'Monitor name cannot exceed 100 characters'),
  url: z
    .string()
    .trim()
    .min(1, 'Target URL is required')
    .url('Enter a valid URL including http:// or https://')
    .refine((val) => val.startsWith('http://') || val.startsWith('https://'), {
      message: 'Only http:// and https:// URLs are supported',
    }),
  method: z.enum(['GET', 'HEAD']),
  intervalMinutes: z.coerce
    .number({ invalid_type_error: 'Select a valid check interval' })
    .refine((val) => [1, 5, 10, 30].includes(val), {
      message: 'Interval must be 1, 5, 10, or 30 minutes',
    }),
  expectedStatus: z.coerce
    .number({ invalid_type_error: 'Enter an HTTP status code' })
    .int('Status code must be a whole number')
    .min(100, 'Status code must be between 100 and 599')
    .max(599, 'Status code must be between 100 and 599'),
  timeoutMs: z.coerce
    .number({ invalid_type_error: 'Enter a timeout in milliseconds' })
    .int('Timeout must be a whole number')
    .min(1000, 'Timeout must be at least 1000 ms')
    .max(30000, 'Timeout cannot exceed 30000 ms'),
  tagsInput: z.string().max(250, 'Tags string is too long').optional().default(''),
});

export function parseTagsInput(tagsInput = '') {
  return [
    ...new Set(
      String(tagsInput)
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean)
    ),
  ].slice(0, 10);
}

export const incidentNoteFormSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Please enter a note before submitting')
    .max(1000, 'Note cannot exceed 1000 characters'),
});
