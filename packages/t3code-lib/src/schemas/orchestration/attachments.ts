// ---
// relationships:
//   implements: library
// ---
/** Mirrors `packages/contracts/src/chatAttachment.ts`. */
import { z } from "zod";
import {
  IsoDateTime,
  MessageId,
  NonNegativeInt,
  ThreadId,
  TrimmedNonEmptyString,
  TrimmedString,
  forwardCompatibleLiteral,
  taggedUnionWithUnknown,
} from "../common.ts";

export const PROVIDER_SEND_TURN_MAX_INPUT_CHARS = 120_000;
export const PROVIDER_SEND_TURN_MAX_ATTACHMENTS = 100;
export const PROVIDER_SEND_TURN_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const PROVIDER_SEND_TURN_MAX_FILE_BYTES = 50 * 1024 * 1024;
export const PROVIDER_SEND_TURN_MAX_DIRECT_FILE_BYTES = 2 * 1024 * 1024 * 1024;
export const PROVIDER_SEND_TURN_SUPPORTED_IMAGE_MIME_TYPES = [
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
const supportedImageMimeTypes = new Set<string>(PROVIDER_SEND_TURN_SUPPORTED_IMAGE_MIME_TYPES);

/** Whether a pasted or picked image mime type can be sent on a provider turn. */
export function isProviderSendTurnSupportedImageMimeType(mimeType: string): boolean {
  return supportedImageMimeTypes.has(mimeType.toLowerCase());
}

export const CHAT_ATTACHMENT_ID_MAX_CHARS = 128;
export const ChatAttachmentId = TrimmedNonEmptyString.max(CHAT_ATTACHMENT_ID_MAX_CHARS).regex(
  /^[a-z0-9_-]+$/i,
);
export type ChatAttachmentId = z.infer<typeof ChatAttachmentId>;

export const SNAP_SHOT_ACCESSIBLE_TEXT_MAX_CHARS = 32_000;
export const SNAP_SHOT_ACCESSIBILITY_MAX_NODES = 10_000;
export const SNAP_SHOT_ACCESSIBILITY_MAX_SERIALIZED_CHARS = 32_000;

const SnapShotAccessibilityBounds = z.looseObject({
  x: NonNegativeInt,
  y: NonNegativeInt,
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
const SnapShotAccessibilityState = z.looseObject({
  active: z.boolean().optional(),
  busy: z.boolean().optional(),
  checked: forwardCompatibleLiteral(["on", "off", "mixed"]).optional(),
  editable: z.boolean().optional(),
  enabled: z.boolean().optional(),
  expanded: z.boolean().optional(),
  focused: z.boolean().optional(),
  selected: z.boolean().optional(),
  visible: z.boolean().optional(),
});
export const SnapShotAccessibilityNode = z.looseObject({
  role: TrimmedNonEmptyString.max(100),
  name: TrimmedNonEmptyString.max(1000).optional(),
  value: TrimmedNonEmptyString.max(8000).optional(),
  description: TrimmedNonEmptyString.max(2000).optional(),
  bounds: SnapShotAccessibilityBounds.nullable(),
  state: SnapShotAccessibilityState.optional(),
  actions: z.array(TrimmedNonEmptyString.max(100)).max(32).optional(),
  get children(): z.ZodArray<typeof SnapShotAccessibilityNode> {
    return z.array(SnapShotAccessibilityNode).max(SNAP_SHOT_ACCESSIBILITY_MAX_NODES);
  },
});
export type SnapShotAccessibilityNode = z.infer<typeof SnapShotAccessibilityNode>;

export const SnapShotAccessibility = taggedUnionWithUnknown("format", [
  z.looseObject({
    format: z.literal("flat-text"),
    text: TrimmedNonEmptyString.max(SNAP_SHOT_ACCESSIBILITY_MAX_SERIALIZED_CHARS),
    truncated: z.boolean(),
  }),
  z.looseObject({
    format: z.literal("element-tree"),
    coordinateSpace: z.literal("captured-image"),
    imageSize: z.looseObject({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }),
    truncated: z.boolean(),
    root: SnapShotAccessibilityNode,
  }),
]).refine((value) => {
  if ("unknown" in value && value.unknown === true) return true;
  if (!("format" in value) || value.format !== "element-tree" || !("root" in value)) return true;
  const stack = [value.root];
  let count = 0;
  while (stack.length) {
    const node = stack.pop();
    if (!node) continue;
    count += 1;
    if (count > SNAP_SHOT_ACCESSIBILITY_MAX_NODES) return false;
    stack.push(...node.children);
  }
  return JSON.stringify(value).length <= SNAP_SHOT_ACCESSIBILITY_MAX_SERIALIZED_CHARS;
});
export type SnapShotAccessibility = z.infer<typeof SnapShotAccessibility>;

export const SnapShotSource = z.looseObject({
  kind: z.literal("snap-shot"),
  capturedAt: IsoDateTime,
  appName: TrimmedNonEmptyString.max(255),
  windowTitle: TrimmedString.max(1_000),
  accessibleText: TrimmedNonEmptyString.max(SNAP_SHOT_ACCESSIBLE_TEXT_MAX_CHARS).optional(),
  accessibility: SnapShotAccessibility.optional(),
  appIdentifier: TrimmedNonEmptyString.max(255).optional(),
  appIconDataUrl: TrimmedNonEmptyString.max(100_000)
    .regex(/^data:image\/png;base64,/i)
    .optional(),
});
export type SnapShotSource = z.infer<typeof SnapShotSource>;

export const ChatImageAttachment = z.looseObject({
  type: z.literal("image"),
  id: ChatAttachmentId,
  name: TrimmedNonEmptyString.max(255),
  mimeType: TrimmedNonEmptyString.max(100).regex(/^image\//i),
  sizeBytes: NonNegativeInt.max(PROVIDER_SEND_TURN_MAX_IMAGE_BYTES),
  source: SnapShotSource.optional(),
});
export type ChatImageAttachment = z.infer<typeof ChatImageAttachment>;

export const PastedTextAttachmentSource = z.looseObject({ _tag: z.literal("pasted-text") });
export type PastedTextAttachmentSource = z.infer<typeof PastedTextAttachmentSource>;

const directFileSize = NonNegativeInt.min(1).max(PROVIDER_SEND_TURN_MAX_DIRECT_FILE_BYTES);

export const ChatFileAttachment = z.looseObject({
  type: z.literal("file"),
  id: ChatAttachmentId,
  name: TrimmedNonEmptyString.max(255),
  mimeType: TrimmedNonEmptyString.max(100),
  sizeBytes: directFileSize,
  /** When present, this is the actual size and sizeBytes is the compatibility size. */
  fullSizeBytes: directFileSize.optional(),
  source: PastedTextAttachmentSource.optional(),
});
export type ChatFileAttachment = z.infer<typeof ChatFileAttachment>;

/** Encode direct files while accepting the compatibility fields from existing records. */
export const ChatFileAttachmentInput = ChatFileAttachment.transform((file) => {
  const size = file.fullSizeBytes ?? file.sizeBytes;
  if (size <= PROVIDER_SEND_TURN_MAX_FILE_BYTES) return file;
  return { ...file, sizeBytes: PROVIDER_SEND_TURN_MAX_FILE_BYTES, fullSizeBytes: size };
});

export const ChatUnknownAttachment = z.looseObject({
  type: TrimmedNonEmptyString.max(50).regex(/^(?!(?:image|file)$)/),
  id: ChatAttachmentId,
  name: TrimmedNonEmptyString.max(255),
  mimeType: TrimmedNonEmptyString.max(100),
  sizeBytes: NonNegativeInt,
});
export type ChatUnknownAttachment = z.infer<typeof ChatUnknownAttachment>;

export const ChatAttachment = z.union([
  ChatImageAttachment,
  ChatFileAttachment,
  ChatUnknownAttachment,
]);
export type ChatAttachment = z.infer<typeof ChatAttachment>;

export const ChatAttachmentInput = z.union([
  ChatImageAttachment,
  ChatFileAttachmentInput,
  ChatUnknownAttachment,
]);

export const PROVIDER_SEND_TURN_MAX_IMAGE_DATA_URL_CHARS = 14_000_000;
export const UploadChatImageAttachment = z.looseObject({
  type: z.literal("image"),
  id: ChatAttachmentId.optional(),
  name: TrimmedNonEmptyString.max(255),
  mimeType: TrimmedNonEmptyString.max(100).regex(/^image\//i),
  sizeBytes: NonNegativeInt.max(PROVIDER_SEND_TURN_MAX_IMAGE_BYTES),
  dataUrl: TrimmedNonEmptyString.max(PROVIDER_SEND_TURN_MAX_IMAGE_DATA_URL_CHARS),
  source: SnapShotSource.optional(),
});
export type UploadChatImageAttachment = z.infer<typeof UploadChatImageAttachment>;
export const UploadChatAttachment = UploadChatImageAttachment;
export type UploadChatAttachment = z.infer<typeof UploadChatAttachment>;

export const PersistChatAttachmentsInput = z.looseObject({
  threadId: ThreadId,
  messageId: MessageId,
  attachments: z.array(UploadChatAttachment),
});
export type PersistChatAttachmentsInput = z.infer<typeof PersistChatAttachmentsInput>;

export const PersistChatAttachmentsResult = z.looseObject({
  attachments: z.array(ChatAttachment),
});
export type PersistChatAttachmentsResult = z.infer<typeof PersistChatAttachmentsResult>;
