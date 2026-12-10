import tseslint from "typescript-eslint";
export default [
  { ...tseslint.configs.base, files: ["**/*.{ts,tsx}"] },
  {
    ignores: [
      "**/dist/**",
      "**/.next/**",
      "**/node_modules/**",
      "**/next-env.d.ts",
      "**/.pgdata/**",
    ],
  },
  {
    rules: {
      "no-debugger": "error",
      "no-constant-condition": "error",
      "no-unreachable": "error",
    },
  },
];
