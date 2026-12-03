import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { TranslationDoc } from '../types/models';

export function subscribeTranslations(
  onData: (docs: Record<string, TranslationDoc>) => void
): () => void {
  return onSnapshot(
    collection(db, 'translations'),
    (snap) => {
      const map: Record<string, TranslationDoc> = {};
      for (const d of snap.docs) {
        map[d.id] = { ...(d.data() as TranslationDoc), langCode: d.id };
      }
      onData(map);
    },
    () => {
      // Fallback gracefully to bundled defaults if offline/unauthenticated
    }
  );
}

export async function upsertTranslationDoc(docData: TranslationDoc): Promise<void> {
  await setDoc(doc(db, 'translations', docData.langCode), {
    ...docData,
    updatedAt: Date.now(),
  });
}
