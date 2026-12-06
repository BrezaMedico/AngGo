import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      "src/generated/**",
      ".next/**",
      "node_modules/**",
      "scripts/**",
      "public/maplibre-gl-worker.mjs",
    ],
  },
];

export default eslintConfig;

