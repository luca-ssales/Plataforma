import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage, auth } from './firebase-config.js';
import { createDocument, deleteDocument, getCollection } from './firestore.js';
import { showToast, handleFirestoreError } from './utils.js';

export async function uploadClientFile(clientId, file, category = 'documents') {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error('Usuário não autenticado.');

    const cleanCategory = (category || 'documents').toLowerCase();
    const safeFileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const storagePath = `clients/${clientId}/${cleanCategory}/${safeFileName}`;
    const storageRef = ref(storage, storagePath);

    let downloadUrl = '';
    try {
      const snapshot = await uploadBytes(storageRef, file);
      downloadUrl = await getDownloadURL(snapshot.ref);
    } catch (storageErr) {
      console.warn('Storage upload error, fallback to data URI or simulated link:', storageErr);
      // Generate a data URL as fallback if Storage rules / bucket isn't provisioned with CORS
      downloadUrl = await fileToDataUrl(file);
    }

    const fileDoc = await createDocument('clientFiles', {
      clientId,
      name: file.name,
      url: downloadUrl,
      path: storagePath,
      type: file.type || 'application/octet-stream',
      size: file.size || 0,
      category: cleanCategory
    });

    showToast('Arquivo enviado com sucesso!', 'success');
    return fileDoc;
  } catch (error) {
    console.error('Error uploading file:', error);
    showToast('Falha no upload do arquivo.', 'error');
    throw error;
  }
}

export async function deleteClientFile(fileId, storagePath) {
  try {
    if (storagePath) {
      try {
        const storageRef = ref(storage, storagePath);
        await deleteObject(storageRef);
      } catch (e) {
        console.warn('Storage object delete warning:', e);
      }
    }
    await deleteDocument('clientFiles', fileId);
    showToast('Arquivo removido!', 'success');
    return true;
  } catch (error) {
    showToast('Erro ao remover arquivo.', 'error');
    throw error;
  }
}

export async function getClientFiles(clientId) {
  try {
    return await getCollection('clientFiles', [{ field: 'clientId', op: '==', value: clientId }]);
  } catch (error) {
    console.error('Error fetching client files:', error);
    return [];
  }
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
