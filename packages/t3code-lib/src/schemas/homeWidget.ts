import { z } from "zod";
import {
  HomeWidgetId,
  IsoDateTime,
  PositiveInt,
  ScheduledTaskId,
  ThreadId,
  TrimmedNonEmptyString,
  forwardCompatibleArray,
  forwardCompatibleLiteral,
} from "./common.ts";

const WidgetText = TrimmedNonEmptyString.max(200);
const Tone = forwardCompatibleLiteral([
  "primary",
  "secondary",
  "accent",
  "success",
  "warning",
  "danger",
]);

const Text = z.looseObject({
  type: z.literal("text"),
  text: WidgetText,
  style: forwardCompatibleLiteral(["title", "body", "caption", "metric"]).optional(),
  tone: Tone.optional(),
});

const Gauge = z.looseObject({
  type: z.literal("gauge"),
  label: WidgetText,
  value: z.number().min(0).max(1),
  valueText: WidgetText.optional(),
  tone: Tone.optional(),
});

const List = z.looseObject({
  type: z.literal("list"),
  items: z
    .array(
      z.looseObject({
        text: WidgetText,
        detail: WidgetText.optional(),
        done: z.boolean().optional(),
      }),
    )
    .max(8),
  toggleable: z.boolean().optional(),
});

const Action = z.discriminatedUnion("type", [
  z.looseObject({
    type: z.literal("url"),
    url: z
      .string()
      .regex(/^https:\/\/\S+$/)
      .max(2000),
  }),
  z.looseObject({ type: z.literal("prompt"), text: WidgetText }),
  z.looseObject({ type: z.literal("runTask"), scheduledTaskId: ScheduledTaskId }),
]);

const Button = z.looseObject({
  type: z.literal("button"),
  label: WidgetText.max(40),
  action: Action,
  tone: Tone.optional(),
});

const Counter = z.looseObject({
  type: z.literal("counter"),
  label: WidgetText,
  value: z.number().int(),
  step: PositiveInt.optional(),
  tone: Tone.optional(),
});

const Row = z.looseObject({
  type: z.literal("row"),
  items: z
    .array(z.discriminatedUnion("type", [Text, Gauge, Button]))
    .min(1)
    .max(4),
});

export const HomeWidgetElement = z.discriminatedUnion("type", [
  Text,
  Gauge,
  List,
  Row,
  Button,
  Counter,
]);
export type HomeWidgetElement = z.infer<typeof HomeWidgetElement>;

/** A Home Screen widget and, when known, the thread that last authored it. */
export const HomeWidget = z.looseObject({
  id: HomeWidgetId,
  title: TrimmedNonEmptyString,
  /** Elements this client can decode, in display order. */
  elements: forwardCompatibleArray(HomeWidgetElement),
  threadId: ThreadId.optional(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type HomeWidget = z.infer<typeof HomeWidget>;

export const HomeWidgetListInput = z.looseObject({});
export type HomeWidgetListInput = z.infer<typeof HomeWidgetListInput>;
export const HomeWidgetListResult = z.looseObject({ widgets: forwardCompatibleArray(HomeWidget) });
export type HomeWidgetListResult = z.infer<typeof HomeWidgetListResult>;

export const HomeWidgetDeleteInput = z.looseObject({ id: HomeWidgetId });
export type HomeWidgetDeleteInput = z.infer<typeof HomeWidgetDeleteInput>;
export const HomeWidgetDeleteResult = HomeWidgetDeleteInput;
export type HomeWidgetDeleteResult = z.infer<typeof HomeWidgetDeleteResult>;

/** Absolute checkbox and counter values. Stock skips a tap whose position and text no longer match. */
export const HomeWidgetApplyEditsInput = z.looseObject({
  id: HomeWidgetId,
  items: z.array(
    z.looseObject({
      element: z.number().int(),
      item: z.number().int(),
      text: z.string(),
      done: z.boolean(),
    }),
  ),
  counters: z.array(
    z.looseObject({
      element: z.number().int(),
      label: z.string(),
      value: z.number().int(),
    }),
  ),
});
export type HomeWidgetApplyEditsInput = z.infer<typeof HomeWidgetApplyEditsInput>;

export const HomeWidgetApplyEditsResult = z.looseObject({
  applied: z.number().int(),
  /** The new widget revision when at least one edit applied. */
  updatedAt: z.string().optional(),
});
export type HomeWidgetApplyEditsResult = z.infer<typeof HomeWidgetApplyEditsResult>;
