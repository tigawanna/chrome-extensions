const SUPPORT_URL = "https://github.com/tigawanna/chrome-extensions/issues/new";

const PRIVACY_ASSETS = [
  '<meta name="color-scheme" content="light dark" />',
  '<link rel="stylesheet" href="../../assets/privacy.css" />',
].join("\n    ");

const SUPPORT_LINK = [
  '<footer class="support">',
  "  Need help or found a problem?",
  `  <a href="${SUPPORT_URL}" target="_blank" rel="noopener noreferrer">Open an issue on GitHub</a>.`,
  "</footer>",
].join("\n    ");

/** Injects the shared light/dark stylesheet and support link into a privacy page. */
export function preparePrivacyPage({ html }) {
  if (!html.includes("</head>")) return html;
  const withStyles = html.replace("</head>", `    ${PRIVACY_ASSETS}\n  </head>`);
  if (!withStyles.includes("</body>")) return withStyles;
  return withStyles.replace("</body>", `    ${SUPPORT_LINK}\n</body>`);
}
