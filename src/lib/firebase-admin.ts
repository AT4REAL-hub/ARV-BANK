import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const require = createRequire(import.meta.url);

function loadFallbackProjectId(): string {
  try {
    const config = require('../../firebase-applet-config.json') as { projectId?: string };
    if (config?.projectId) return config.projectId;
  } catch {
    try {
      const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
        if (parsed?.projectId) return parsed.projectId;
      }
    } catch {
      // Ignore missing local config when FIREBASE_PROJECT_ID env var is provided
    }
  }
  return 'algebraic-operative-gdrm3';
}

function initFirebaseAdminApp() {
  if (getApps().length) {
    return getApp();
  }

  const projectId =
    process.env['FIREBASE_PROJECT_ID']?.trim() || loadFallbackProjectId();
  const serviceAccountJson = process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim();

  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      return initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || projectId,
      });
    } catch (error) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON, falling back to projectId only:', error);
    }
  }

  return initializeApp({
    projectId,
  });
}

const adminApp = initFirebaseAdminApp();
export const adminAuth = getAuth(adminApp);
