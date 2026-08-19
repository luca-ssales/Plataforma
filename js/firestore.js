import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  limit
} from 'firebase/firestore';
import { db, auth } from './firebase-config.js';
import { handleFirestoreError } from './utils.js';

// Generic CRUD Operations with User Scoping
export async function createDocument(collectionName, data) {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('Usuário não autenticado.');

    const now = new Date().toISOString();
    const payload = {
      ...data,
      createdBy: user.uid,
      createdAt: now,
      updatedAt: now
    };

    const docRef = await addDoc(collection(db, collectionName), payload);
    
    // Log activity if not an activity log itself
    if (collectionName !== 'activityLogs') {
      await logActivity({
        title: getActivityTitle('create', collectionName, data),
        description: getActivityDescription('create', collectionName, data),
        type: collectionName,
        entityType: collectionName,
        entityId: docRef.id
      });
    }

    return { id: docRef.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, 'create', collectionName);
    throw error;
  }
}

export async function setDocumentWithId(collectionName, id, data) {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('Usuário não autenticado.');

    const now = new Date().toISOString();
    const payload = {
      ...data,
      id,
      createdBy: user.uid,
      updatedAt: now,
      createdAt: data.createdAt || now
    };

    await setDoc(doc(db, collectionName, id), payload, { merge: true });
    return payload;
  } catch (error) {
    handleFirestoreError(error, 'write', `${collectionName}/${id}`);
    throw error;
  }
}

export async function updateDocument(collectionName, id, data) {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('Usuário não autenticado.');

    const docRef = doc(db, collectionName, id);
    const now = new Date().toISOString();
    const payload = {
      ...data,
      updatedAt: now
    };

    // Remove undefined values to prevent Firestore errors
    Object.keys(payload).forEach(key => payload[key] === undefined && delete payload[key]);

    await updateDoc(docRef, payload);

    if (collectionName !== 'activityLogs') {
      await logActivity({
        title: getActivityTitle('update', collectionName, data),
        description: `Registro atualizado no módulo ${collectionName}`,
        type: collectionName,
        entityType: collectionName,
        entityId: id
      });
    }

    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, 'update', `${collectionName}/${id}`);
    throw error;
  }
}

export async function deleteDocument(collectionName, id) {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('Usuário não autenticado.');

    await deleteDoc(doc(db, collectionName, id));

    await logActivity({
      title: `Item removido`,
      description: `Registro #${id} excluído de ${collectionName}`,
      type: 'delete',
      entityType: collectionName,
      entityId: id
    });

    return true;
  } catch (error) {
    handleFirestoreError(error, 'delete', `${collectionName}/${id}`);
    throw error;
  }
}

export async function getDocument(collectionName, id) {
  try {
    const docRef = doc(db, collectionName, id);
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) return null;
    return { id: docSnap.id, ...docSnap.data() };
  } catch (error) {
    handleFirestoreError(error, 'get', `${collectionName}/${id}`);
    throw error;
  }
}

export async function getCollection(collectionName, extraWhere = []) {
  try {
    const user = auth.currentUser;
    if (!user) return [];

    let q = query(
      collection(db, collectionName),
      where('createdBy', '==', user.uid)
    );

    for (const w of extraWhere) {
      q = query(q, where(w.field, w.op, w.value));
    }

    const querySnapshot = await getDocs(q);
    const results = [];
    querySnapshot.forEach((d) => {
      results.push({ id: d.id, ...d.data() });
    });
    return results;
  } catch (error) {
    handleFirestoreError(error, 'list', collectionName);
    return [];
  }
}

// Real-time snapshot listener helper
export function subscribeToCollection(collectionName, callback, extraWhere = []) {
  const user = auth.currentUser;
  if (!user) return () => {};

  let q = query(
    collection(db, collectionName),
    where('createdBy', '==', user.uid)
  );

  for (const w of extraWhere) {
    q = query(q, where(w.field, w.op, w.value));
  }

  const unsubscribe = onSnapshot(
    q,
    (querySnapshot) => {
      const results = [];
      querySnapshot.forEach((d) => {
        results.push({ id: d.id, ...d.data() });
      });
      callback(results);
    },
    (error) => {
      handleFirestoreError(error, 'list', collectionName);
    }
  );

  return unsubscribe;
}

// Activity Logger
export async function logActivity({ title, description, type, entityType, entityId }) {
  try {
    const user = auth.currentUser;
    if (!user) return;

    await addDoc(collection(db, 'activityLogs'), {
      title: title || 'Ação realizada',
      description: description || '',
      type: type || 'general',
      entityType: entityType || '',
      entityId: entityId || '',
      createdBy: user.uid,
      createdAt: new Date().toISOString()
    });
  } catch (e) {
    console.warn('Failed to log activity:', e);
  }
}

function getActivityTitle(action, collectionName, data) {
  const name = data.companyName || data.title || data.planName || data.domain || data.name || 'Registro';
  switch (collectionName) {
    case 'leads':
      return action === 'create' ? `Novo lead: ${name}` : `Lead atualizado: ${name}`;
    case 'clients':
      return action === 'create' ? `Cliente cadastrado: ${name}` : `Cliente atualizado: ${name}`;
    case 'projects':
      return action === 'create' ? `Novo projeto: ${name}` : `Projeto atualizado: ${name}`;
    case 'contracts':
      return action === 'create' ? `Contrato gerado: ${name}` : `Contrato atualizado: ${name}`;
    case 'payments':
      return action === 'create' ? `Fatura emitida: ${data.description || name}` : `Pagamento atualizado`;
    case 'proposals':
      return action === 'create' ? `Proposta criada: ${name}` : `Proposta atualizada: ${name}`;
    case 'demos':
      return action === 'create' ? `Demo criada: ${name}` : `Demo atualizada: ${name}`;
    case 'tasks':
      return action === 'create' ? `Tarefa criada: ${name}` : `Tarefa atualizada: ${name}`;
    default:
      return `${collectionName}: ${name}`;
  }
}

function getActivityDescription(action, collectionName, data) {
  if (collectionName === 'leads') {
    return `${data.niche || 'Nicho geral'} • Valor est.: R$ ${data.estimatedValue || 0}`;
  }
  if (collectionName === 'payments') {
    return `${data.type || 'Fatura'} • ${data.status === 'Pago' ? 'Pago' : 'Pendente'}`;
  }
  if (collectionName === 'projects') {
    return `Status: ${data.status || 'Briefing'}`;
  }
  return `Operação realizada com sucesso`;
}
