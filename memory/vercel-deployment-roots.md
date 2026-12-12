---
name: Vercel monorepo roots
description: Deployment behavior when Vercel selects an artifact directory inside a pnpm monorepo.
---

When Vercel imports a detected deployable directory, it runs package scripts from that directory rather than from the repository root. The selected package must therefore expose its own Vercel build script and write to the output directory configured for that project.

**Why:** A root-level build script is not visible when Vercel runs `pnpm run ...` inside a selected artifact directory, even when the repository root contains the script.

**How to apply:** For each Vercel project created from a monorepo artifact, keep the artifact's build command and output directory aligned. Do not assume the root `package.json` or root output folder is used.