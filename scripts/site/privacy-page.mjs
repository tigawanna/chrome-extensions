const PRIVACY_ASSETS = [
  '<meta name="color-scheme" content="light dark" />',
  '<link rel="stylesheet" href="../../assets/privacy.css" />',
].join("\n    ");

/** Injects the shared light/dark stylesheet after each app's own inline styles. */
export function preparePrivacyPage({ html }) {
  if (!html.includes("</head>")) return html;
  return html.replace("</head>", `    ${PRIVACY_ASSETS}\n  </head>`);
}
