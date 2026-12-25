import { appsSettingsGet } from "@busy-app/busy-lib";
import { device } from "@shared/device";

/** Stored values: a flat field_id → value map, with groups as nested objects. */
export type SettingsValues = Record<string, unknown>;

/**
 * Reads the app's settings. The bar fills in the defaults of settings.json.
 * Apps can read their settings but not write them; the user changes them on the device or in the web interface.
 */
export async function loadValues(appId: string): Promise<SettingsValues> {
  return (await appsSettingsGet(device, { app_id: appId })).values;
}
