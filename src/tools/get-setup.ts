import type { ContentStore } from "../types.js";

export const getSetupTool = {
  name: "get_setup",
  description:
    "Get universal USWDS project setup instructions including how to load CSS, JavaScript, " +
    "and initialize the design system. Use this when setting up USWDS for the first time in a project.",
  inputSchema: {
    type: "object" as const,
    properties: {},
    required: [],
  },
  handler(_args: unknown, store: ContentStore) {
    const setupGuide = `# USWDS Project Setup Guide

## Overview

USWDS requires proper loading of CSS and JavaScript files in a specific order to function correctly. Interactive components (banner, header, modal, accordion, footer, date picker, etc.) will not work without the JavaScript setup.

## CSS Setup

### Option 1: npm + bundler (Vite, Webpack, etc.)

\`\`\`typescript
// In your main JavaScript/TypeScript entry file
import '@uswds/uswds/css/uswds.css';
\`\`\`

### Option 2: Direct link tag

\`\`\`html
<head>
  <link rel="stylesheet" href="/node_modules/@uswds/uswds/dist/css/uswds.css">
</head>
\`\`\`

### Option 3: CDN

\`\`\`html
<head>
  <link rel="stylesheet" href="https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist/css/uswds.css">
</head>
\`\`\`

---

## JavaScript Setup (CRITICAL)

USWDS uses a **UMD/CommonJS bundle** that cannot be imported as an ES module. You must use regular \`<script>\` tags.

### Two required scripts in specific order:

#### 1. uswds-init.js (in \`<head>\`)

**Purpose:** Prevents flash of unstyled content (FOUC) and cumulative layout shift (CLS) by adding \`usa-js-loading\` class to \`<html>\`.

**MUST be loaded synchronously** (no \`defer\` or \`async\`) so it runs before first paint.

\`\`\`html
<html lang="en" class="usa-js-loading">
  <head>
    <!-- Load USWDS init script - SYNC, no defer/async -->
    <script src="/node_modules/@uswds/uswds/dist/js/uswds-init.js"></script>
  </head>
\`\`\`

**CDN version:**
\`\`\`html
<script src="https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist/js/uswds-init.js"></script>
\`\`\`

#### 2. uswds.min.js (before \`</body>\`)

**Purpose:** Initializes all interactive USWDS components by auto-scanning the DOM.

**Load as a regular script tag** (not \`type="module"\`).

\`\`\`html
  <!-- Before closing body tag -->
  <script src="/node_modules/@uswds/uswds/dist/js/uswds.min.js"></script>
</body>
\`\`\`

**CDN version:**
\`\`\`html
<script src="https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist/js/uswds.min.js"></script>
\`\`\`

---

## Complete Example (npm + Vite/bundler)

\`\`\`html
<!doctype html>
<html lang="en" class="usa-js-loading">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>My USWDS Site</title>

    <!-- USWDS init script - sync, in head -->
    <script src="/node_modules/@uswds/uswds/dist/js/uswds-init.js"></script>
  </head>
  <body>
    <!-- Your USWDS components here -->

    <!-- USWDS main script - regular script before </body> -->
    <script src="/node_modules/@uswds/uswds/dist/js/uswds.min.js"></script>

    <!-- Your app scripts (can be type="module") -->
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
\`\`\`

In \`main.ts\`:
\`\`\`typescript
import '@uswds/uswds/css/uswds.css';
// That's it! The USWDS JS loaded via script tag handles initialization
\`\`\`

---

## Complete Example (CDN)

\`\`\`html
<!doctype html>
<html lang="en" class="usa-js-loading">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>My USWDS Site</title>

    <!-- USWDS CSS -->
    <link rel="stylesheet" href="https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist/css/uswds.css">

    <!-- USWDS init script - sync, in head -->
    <script src="https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist/js/uswds-init.js"></script>
  </head>
  <body>
    <!-- Your USWDS components here -->

    <!-- USWDS main script - before </body> -->
    <script src="https://unpkg.com/@uswds/uswds@${store.uswdsVersion}/dist/js/uswds.min.js"></script>
  </body>
</html>
\`\`\`

---

## Common Mistakes to Avoid

❌ **DO NOT** use \`import '@uswds/uswds'\` in a module script
   - The USWDS bundle is UMD/CommonJS and doesn't work as an ES module import

❌ **DO NOT** load uswds-init.js with \`defer\` or \`async\`
   - It must run synchronously before first paint

❌ **DO NOT** load uswds.min.js as \`type="module"\`
   - Use a regular script tag

❌ **DO NOT** forget the \`usa-js-loading\` class on \`<html>\`
   - This is set automatically by uswds-init.js but can be added manually

---

## Components Requiring uswds-init.js

These components specifically need uswds-init.js in the \`<head>\`:
- Banner
- Header (all variants)
- Modal

Other interactive components (accordion, footer, date picker, combo box, etc.) work with just the main uswds.min.js file.

---

Current USWDS version: ${store.uswdsVersion}
`;

    return {
      content: [{ type: "text" as const, text: setupGuide }],
    };
  },
};
