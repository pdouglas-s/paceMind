import { getClientDb } from "@/lib/firebase/client";
import { collection, getDocs, writeBatch } from "firebase/firestore";

interface ClearChatHistoricoInput {
  uid: string;
}

const FIRESTORE_BATCH_LIMIT = 450;

export async function clearChatHistorico(input: ClearChatHistoricoInput) {
  const db = getClientDb();
  const ref = collection(db, "usuarios", input.uid, "historico_chat");
  const snapshot = await getDocs(ref);

  if (snapshot.empty) {
    return 0;
  }

  const docs = snapshot.docs;

  for (let index = 0; index < docs.length; index += FIRESTORE_BATCH_LIMIT) {
    const chunk = docs.slice(index, index + FIRESTORE_BATCH_LIMIT);
    const batch = writeBatch(db);

    chunk.forEach((docRef) => {
      batch.delete(docRef.ref);
    });

    await batch.commit();
  }

  return docs.length;
}
