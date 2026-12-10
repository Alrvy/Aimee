import { dirname, join } from "node:path";
const web = dirname(require.resolve("@aimee/web/package.json"));
export const schoolFonts = join(web, "../../packages/ui/assets");
export const schoolLogo = join(web, "public/aimee-logo.jpg");
