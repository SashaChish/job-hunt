import { z } from 'zod';

export const SNACKBAR_KINDS = ['info', 'success', 'warning', 'danger'] as const;
export type SnackbarKind = (typeof SNACKBAR_KINDS)[number];

/** What a notice offers to do next: a page it links to, or something the page it is on does. Only a link is kept across navigation. */
export type SnackbarAction =
  | { readonly label: string; readonly href: string }
  | { readonly label: string; readonly onSelect: () => void };

/** What the snackbar shows. A new object shows a new message, also when its text is the same as before. */
export interface SnackbarMessage {
  readonly kind: SnackbarKind;
  readonly title: string;
  readonly text: string;
  readonly action?: SnackbarAction;
}

/** The part of a message that a page can hand to the next one. */
export const storedMessageSchema = z.object({
  kind: z.enum(SNACKBAR_KINDS),
  title: z.string(),
  text: z.string(),
  action: z.object({ label: z.string(), href: z.string() }).optional(),
});
export type StoredMessage = z.infer<typeof storedMessageSchema>;

/** What a page leaves in session storage for the next page: a notice that was showing while it was left. */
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
