import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import importPlugin from "eslint-plugin-import";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  {
    // Bounded-context isolation. See src/shared/README.md and
    // docs/superpowers/specs/2026-04-18-order-flow-mvp-design.md §5.2.
    plugins: { import: importPlugin },
    rules: {
      "import/no-restricted-paths": ["error", {
        zones: [
          // Sections may not import each other's domains
          { target: "./src/domains/folio",    from: "./src/domains/strategy",
            message: "domains/folio must not import from domains/strategy; go through HTTP or shared/" },
          { target: "./src/domains/strategy", from: "./src/domains/folio",
            message: "domains/strategy must not import from domains/folio; go through HTTP or shared/" },

          // Sections may not import each other's components
          { target: "./src/components/folio",    from: "./src/components/strategy",
            message: "cross-section component import forbidden; duplicate if you really need it" },
          { target: "./src/components/strategy", from: "./src/components/folio",
            message: "cross-section component import forbidden; duplicate if you really need it" },

          // domains/ is pure — no I/O, no UI, no framework imports
          { target: "./src/domains", from: "./src/app",
            message: "domains/ must be pure; app/ is a driver layer" },
          { target: "./src/domains", from: "./src/components",
            message: "domains/ must be pure; no UI dependencies" },
          { target: "./src/domains", from: "./src/infrastructure",
            message: "domains/ must be pure; adapters implement ports, not the other way" },

          // shared/ is a leaf — no sectioned code may be imported from it
          { target: "./src/shared", from: "./src/domains",
            message: "shared/ must not depend on any domain" },
          { target: "./src/shared", from: "./src/components/folio",
            message: "shared/ must not depend on folio UI" },
          { target: "./src/shared", from: "./src/components/strategy",
            message: "shared/ must not depend on strategy UI" },
          { target: "./src/shared", from: "./src/app",
            message: "shared/ must not depend on app/ routes" },

          // components/ui is a leaf primitive — no domain/section knowledge
          { target: "./src/components/ui", from: "./src/domains",
            message: "UI primitives must not know about domains" },
          { target: "./src/components/ui", from: "./src/components/folio",
            message: "UI primitives must not know about folio section" },
          { target: "./src/components/ui", from: "./src/components/strategy",
            message: "UI primitives must not know about strategy section" },
        ],
      }],
    },
  },
]);

export default eslintConfig;
