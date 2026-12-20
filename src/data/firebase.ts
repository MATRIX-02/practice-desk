import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore'
import { firebaseConfig, useEmulators } from './env'

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null

export function getFirebase() {
  if (!app) {
    app = initializeApp(
      useEmulators && !firebaseConfig.apiKey
        ? { apiKey: 'demo-key', projectId: 'demo-practice-desk', authDomain: 'demo-practice-desk.firebaseapp.com' }
        : { ...firebaseConfig },
    )
    auth = getAuth(app)
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
    if (useEmulators) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
      connectFirestoreEmulator(db, '127.0.0.1', 8080)
    }
  }
  return { app: app!, auth: auth!, db: db! }
}
