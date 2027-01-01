import js from "@eslint/js"
import prettier from "eslint-config-prettier"
import hooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

export default [
  {
    ignores: [
      "**/node_modules/**",
      ".local/**",
      ".claude/**",
      ".next/**",
      ".desktop-next/**",
      "desktop/release/**",
      "public/readers/**",
      "next-env.d.ts",
      "tests/legacy/**",
      "test-results/**",
      "playwright-report/**",
    ],
  },
  js.configs.recommended,
  {
    rules: {
      // Keep intentional full-width spacing in Chinese labels and templates.
      "no-irregular-whitespace": [
        "error",
        { skipStrings: true, skipTemplates: true, skipRegExps: true, skipJSXText: true },
      ],
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-useless-escape": "warn",
    },
  },
  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    files: ["**/*.{ts,tsx}"],
  })),
  {
    files: ["*.{js,mjs}", "desktop/**/*.cjs", "tests/**/*.{cjs,mjs}"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["tests/**/*.mjs"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["public/pcm-worklet.js"],
    languageOptions: { globals: { AudioWorkletProcessor: "readonly", registerProcessor: "readonly" } },
  },
  {
    files: ["app/**/*.{ts,tsx}"],
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    files: ["tests/**/*.ts", "lib/**/providerNetwork.ts", "lib/**/qwen.ts"],
    rules: { "@typescript-eslint/no-require-imports": "warn" },
  },
  {
    files: ["tests/**/*.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "warn" },
  },
  prettier,
]
