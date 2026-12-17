import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

function initFirebaseAdminApp() {
  if (getApps().length) {
    return getApp();
  }

  const projectId =
    process.env['FIREBASE_PROJECT_ID']?.trim() || firebaseConfig.projectId;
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
