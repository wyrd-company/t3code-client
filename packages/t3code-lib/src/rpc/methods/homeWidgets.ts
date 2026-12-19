import {
  HomeWidgetApplyEditsInput,
  HomeWidgetApplyEditsResult,
  HomeWidgetDeleteInput,
  HomeWidgetDeleteResult,
  HomeWidgetListInput,
  HomeWidgetListResult,
} from "../../schemas/homeWidget.ts";
import { defineMethod } from "../spec.ts";

export const homeWidgetsMethods = {
  /** Streams the current Home Screen widget list and subsequent full lists. Requires `orchestration:read`. */
  "homeWidgets.subscribe": defineMethod({
    payload: HomeWidgetListInput,
    success: HomeWidgetListResult,
    stream: true,
    scope: "orchestration:read",
  }),
  /** Applies absolute checkbox and counter edits that still match. Requires `orchestration:operate`. */
  "homeWidgets.applyEdits": defineMethod({
    payload: HomeWidgetApplyEditsInput,
    success: HomeWidgetApplyEditsResult,
    stream: false,
    scope: "orchestration:operate",
  }),
  /** Removes a Home Screen widget. Requires `orchestration:operate`. */
  "homeWidgets.delete": defineMethod({
    payload: HomeWidgetDeleteInput,
    success: HomeWidgetDeleteResult,
    stream: false,
    scope: "orchestration:operate",
  }),
};
