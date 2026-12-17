import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // SQL must be parameterised. Use Prisma's methods or the $queryRaw`...` template.
      "no-restricted-properties": [
        "error",
        ...[{ property: "$queryRawUnsafe" }, { property: "$executeRawUnsafe" }, { object: "Prisma", property: "raw" }].map((rule) => ({
          ...rule,
          message: "This allows SQL injection. Use Prisma's methods or the $queryRaw`...` template.",
        })),
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "server/generated/**",
  ]),
]);

export default eslintConfig;
