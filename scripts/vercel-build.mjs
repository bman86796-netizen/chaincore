import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const repositoryRoot = process.cwd();
const outputDirectory = resolve(repositoryRoot, 'public');
const artifactOutputDirectory = resolve(
  repositoryRoot,
  'artifacts/chaincore-service-center/dist/public',
);
const outputIndex = resolve(outputDirectory, 'index.html');
const artifactOutputIndex = resolve(artifactOutputDirectory, 'index.html');

rmSync(outputDirectory, { recursive: true, force: true });

execFileSync(
  'pnpm',
  ['--filter', '@workspace/chaincore-service-center', 'run', 'build'],
  {
    cwd: repositoryRoot,
    env: {
      ...process.env,
      VERCEL: '1',
      PORT: process.env.PORT ?? '3000',
      BASE_PATH: process.env.BASE_PATH ?? '/',
    },
    stdio: 'inherit',
  },
);

if (!existsSync(outputIndex) && existsSync(artifactOutputIndex)) {
  mkdirSync(outputDirectory, { recursive: true });
  cpSync(artifactOutputDirectory, outputDirectory, { recursive: true });
}

if (!existsSync(outputIndex)) {
  throw new Error(
    `Vercel build completed without creating ${outputIndex}.`,
  );
}

console.log(`Vercel output verified: ${outputIndex}`);