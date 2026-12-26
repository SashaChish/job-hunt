import { z } from 'zod';

export const SNACKBAR_KINDS = ['info', 'success', 'warning', 'danger'] as const;
export type SnackbarKind = (typeof SNACKBAR_KINDS)[number];

/** Only a link is kept across navigation. */
export type SnackbarAction =
  | { readonly label: string; readonly href: string }
  | { readonly label: string; readonly onSelect: () => void };

/** A new object shows a new message, also when its text is the same as before. */
export interface SnackbarMessage {
  readonly kind: SnackbarKind;
  readonly title: string;
  readonly text: string;
  readonly action?: SnackbarAction;
}

export const storedMessageSchema = z.object({
  kind: z.enum(SNACKBAR_KINDS),
  title: z.string(),
  text: z.string(),
  action: z.object({ label: z.string(), href: z.string() }).optional(),
});
export type StoredMessage = z.infer<typeof storedMessageSchema>;

export const storedNoticeSchema = z.discriminatedUnion('isHeld', [
  z.object({ isHeld: z.literal(false), message: storedMessageSchema, expiresAt: z.number() }),
  z.object({
    isHeld: z.literal(true),
    message: storedMessageSchema,
    remainingMs: z.number().min(0),
  }),
]);
export type StoredNotice = z.infer<typeof storedNoticeSchema>;

export const storedSnackbarStateSchema = z.object({ notice: storedNoticeSchema.nullable() });
