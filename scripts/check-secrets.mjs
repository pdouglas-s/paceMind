import { execSync } from "node:child_process";

const secretPatterns = [
  { label: "Google API key", regex: /AIza[0-9A-Za-z\-_]{20,}/g },
  { label: "Private key header", regex: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g },
  { label: "Firebase admin SDK key file", regex: /firebase-adminsdk/gi },
  { label: "Service account key file", regex: /serviceAccountKey/gi },
  { label: "Gemini API key env", regex: /GEMINI_API_KEY\s*=\s*["']?[A-Za-z0-9_\-]{20,}/g },
  { label: "Firebase private key env", regex: /FIREBASE_PRIVATE_KEY\s*=\s*["']?[^\n\r]+/g },
];

const allowListPaths = [
  ".env.example",
  "package-lock.json",
  ".gitignore",
  "scripts/check-secrets.mjs",
];

function getStagedFiles() {
  const output = execSync("git diff --cached --name-only --diff-filter=ACMR", {
    encoding: "utf8",
  }).trim();

  if (!output) {
    return [];
  }

  return output.split(/\r?\n/).filter(Boolean);
}

function getStagedFileContent(filePath) {
  try {
    return execSync(`git show :"${filePath.replace(/"/g, '\\"')}"`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 5 * 1024 * 1024,
    });
  } catch {
    return "";
  }
}

function isAllowedPath(filePath) {
  return allowListPaths.some((allowed) => filePath === allowed);
}

function run() {
  const stagedFiles = getStagedFiles();

  if (stagedFiles.length === 0) {
    process.exit(0);
  }

  const findings = [];

  for (const filePath of stagedFiles) {
    if (isAllowedPath(filePath)) {
      continue;
    }

    const content = getStagedFileContent(filePath);

    if (!content) {
      continue;
    }

    for (const pattern of secretPatterns) {
      if (pattern.regex.test(content)) {
        findings.push({ filePath, label: pattern.label });
      }
      pattern.regex.lastIndex = 0;
    }
  }

  if (findings.length > 0) {
    console.error("\n❌ Commit bloqueado: possível segredo detectado nos arquivos staged.\n");
    for (const finding of findings) {
      console.error(`- ${finding.filePath} (${finding.label})`);
    }
    console.error("\nRevise os arquivos, remova o segredo e tente novamente.");
    process.exit(1);
  }

  process.exit(0);
}

run();
