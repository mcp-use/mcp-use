export { registerViews } from "./register.js";
export type {
  ExternalViewManifestEntry,
  InlineViewManifestEntry,
  UiPermissions,
  ViewManifestEntry,
  ViewsManifest,
} from "./types.js";
export {
  createLandingAssetsHandler,
  createViewPublicHandler,
  createViewAssetsHandler,
} from "./routes.js";
