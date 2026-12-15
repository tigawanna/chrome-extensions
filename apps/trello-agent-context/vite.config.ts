import { createExtensionConfig } from "@repo/extension-kit/vite";

export default createExtensionConfig({
  additionalInputs: ["src/devtools/panel.html"],
  analyze: true,
});
