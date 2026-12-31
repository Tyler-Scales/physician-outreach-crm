import type { Services } from './sharepointStore';

/**
 * Connection between this app and one tenant's SharePoint lists.
 *
 * In the public repository this stays null, so the app runs on sample data.
 * During installation, `npm run wire` rewrites this file to import the data
 * services that the Copilot Managed Runtime CLI generated for that tenant.
 */
export const services: Services | null = null;

/** Returns the signed-in user's display name. Set by `npm run wire`. */
export const getUserName: (() => Promise<string>) | null = null;
