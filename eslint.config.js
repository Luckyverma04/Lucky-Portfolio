import js from "@eslint/js";
import globals from "globals";
import reactPlugin from "eslint-plugin-react";
import reactHooksPlugin from "eslint-plugin-react-hooks";

export default [
  { ignores: ["dist/", "node_modules/", "coverage/", "scripts/", "*.config.*", "*.config.js", "src/", "backend/src/", "lucky-portfolio-3d/"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, ...globals.node, ...globals.es2021 },
    },
    settings: { react: { version: "18.3" } },
    plugins: {
      react: reactPlugin,
      "react-hooks": reactHooksPlugin,
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooksPlugin.configs.recommended.rules,
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["backend/**/*.js"],
    languageOptions: {
      globals: { ...globals.node, ...globals.es2021 },
    },
  },
  // Lint only new test and config files
  {
    files: ["**/__tests__/**/*.{js,jsx}", "**/*.config.{js,json}", "scripts/**/*.js", "eslint.config.js", "vitest.config.js", "vitest.setup.js"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ...globals.es2021, beforeAll: "readonly", afterAll: "readonly", vi: "readonly", describe: "readonly", it: "readonly", expect: "readonly", beforeEach: "readonly", afterEach: "readonly" },
    },
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react/no-unescaped-entities": "off",
      "react/no-unknown-property": "off",
    },
  },
];