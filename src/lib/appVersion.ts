// The version of this build. package.json, Cargo.toml and tauri.conf.json are bumped together
// by the release workflow, so package.json is the version the installer shows too.
import { version } from "../../package.json";

export const APP_VERSION: string = version;
