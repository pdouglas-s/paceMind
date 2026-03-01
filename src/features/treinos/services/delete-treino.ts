import { getClientDb } from "@/lib/firebase/client";
import { deleteDoc, doc } from "firebase/firestore";

interface DeleteTreinoInput {
  uid: string;
  treinoId: string;
}

export async function deleteTreino(input: DeleteTreinoInput) {
  const db = getClientDb();
  const treinoRef = doc(db, "usuarios", input.uid, "historico_treinos", input.treinoId);
  await deleteDoc(treinoRef);
}
