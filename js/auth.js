import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { auth, db } from './firebase-config.js';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { showToast } from './utils.js';

let currentUser = null;
let authChangeCallbacks = [];

export function onAuthChanged(callback) {
  authChangeCallbacks.push(callback);
  if (currentUser !== null) {
    callback(currentUser);
  }
}

export function getCurrentUser() {
  return currentUser || auth.currentUser;
}

export async function loginUser(email, password) {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    showToast('Login realizado com sucesso!', 'success');
    return userCredential.user;
  } catch (error) {
    console.error('Login error:', error);
    let msg = 'Falha ao autenticar.';
    if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password') {
      msg = 'E-mail ou senha incorretos.';
    } else if (error.code === 'auth/invalid-email') {
      msg = 'E-mail inválido.';
    } else if (error.code === 'auth/too-many-requests') {
      msg = 'Muitas tentativas. Aguarde alguns instantes.';
    }
    showToast(msg, 'error');
    throw error;
  }
}

export async function registerUser(email, password, name = 'Desenvolvedor') {
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    // Set display name
    await updateProfile(user, { displayName: name });

    // Create user profile in Firestore
    const userDocRef = doc(db, 'users', user.uid);
    await setDoc(userDocRef, {
      id: user.uid,
      email: user.email,
      name: name,
      role: 'admin',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    // Create default settings
    const settingsDocRef = doc(db, 'settings', user.uid);
    await setDoc(settingsDocRef, {
      developerName: name,
      brandName: 'LancerPro Studio',
      email: user.email,
      phone: '(11) 98765-4321',
      whatsapp: '5511987654321',
      city: 'São Paulo - SP',
      document: '00.000.000/0001-00',
      address: 'Av. Paulista, 1000 - Bela Vista',
      defaultSiteValue: 8500,
      defaultMaintenanceValue: 450,
      defaultDeadline: '20 a 30 dias úteis',
      defaultChangesCount: '3 rodadas de revisão',
      updatedAt: new Date().toISOString()
    });

    // Seed default contract template
    await seedDefaultTemplates(user.uid);

    showToast('Conta criada com sucesso!', 'success');
    return user;
  } catch (error) {
    console.error('Registration error:', error);
    let msg = 'Erro ao criar conta.';
    if (error.code === 'auth/email-already-in-use') {
      msg = 'Este e-mail já está em uso.';
    } else if (error.code === 'auth/weak-password') {
      msg = 'A senha deve ter pelo menos 6 caracteres.';
    }
    showToast(msg, 'error');
    throw error;
  }
}

export async function resetPassword(email) {
  try {
    await sendPasswordResetEmail(auth, email);
    showToast('E-mail de recuperação enviado!', 'success');
  } catch (error) {
    showToast('Erro ao enviar e-mail de recuperação.', 'error');
    throw error;
  }
}

export async function logoutUser() {
  try {
    await signOut(auth);
    showToast('Sessão encerrada.', 'info');
  } catch (error) {
    showToast('Erro ao encerrar sessão.', 'error');
  }
}

async function seedDefaultTemplates(userId) {
  try {
    const templateDocRef = doc(db, 'contractTemplates', `${userId}_default`);
    await setDoc(templateDocRef, {
      title: 'Contrato Padrão de Desenvolvimento Web',
      description: 'Template completo com termos de escopo, prazos, propriedade intelectual e pagamento.',
      isDefault: true,
      createdBy: userId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      content: `CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE DESENVOLVIMENTO DE SOFTWARE E WEB

CONTRATADA: {{minha_empresa}}, com sede em {{minha_cidade}}, representada por {{meu_nome}}, sob o documento {{meu_documento}}.

CONTRATANTE: {{empresa}}, pessoa jurídica de direito privado, inscrita sob o CNPJ/CPF {{cpf_cnpj}}, com endereço em {{endereco}}, neste ato representada por {{cliente_nome}}, e-mail {{email}}, telefone/WhatsApp {{telefone}}.

As partes acima qualificadas têm, entre si, justo e acordado o presente Contrato de Prestação de Serviços, mediante as seguintes cláusulas:

CLÁUSULA 1ª - DO OBJETO
O presente contrato tem por objeto o desenvolvimento de website/sistema denominado "{{projeto}}", conforme escopo detalhado na proposta comercial aprovada.

CLÁUSULA 2ª - DOS PRAZOS E ENTREGAS
A CONTRATADA compromete-se a entregar o projeto no prazo estimado de {{prazo}}, contados a partir da data de assinatura e envio de todo o material necessário pelo CONTRATANTE.

CLÁUSULA 3ª - DOS VALORES E FORMAS DE PAGAMENTO
Pela prestação dos serviços contratados, o CONTRATANTE pagará à CONTRATADA o valor total de {{valor}}, nas seguintes condições:
a) Entrada de {{entrada}} a ser paga na assinatura deste contrato;
b) Saldo restante de {{saldo}} na entrega e aprovação final do projeto.

CLÁUSULA 4ª - DA HOSPEDAGEM E MANUTENÇÃO
A manutenção preventiva, suporte técnico e hospedagem especializada serão regidos por plano mensal no valor de {{valor_manutencao}}/mês, cobrado a partir da publicação do projeto.

CLÁUSULA 5ª - DO FORO
Para dirimir quaisquer controvérsias oriundas deste contrato, as partes elegem o foro da comarca de {{cidade}}.

{{cidade}}, {{data}}.

_______________________________________
{{minha_empresa}} (Contratada)

_______________________________________
{{empresa}} / {{cliente_nome}} (Contratante)`
    });
  } catch (e) {
    console.warn('Could not seed default contract template:', e);
  }
}

// Global Auth State Observer
export function initAuth() {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    const loginScreen = document.getElementById('screen-login');
    const appScreen = document.getElementById('screen-app');

    if (user) {
      if (loginScreen) loginScreen.classList.add('hidden');
      if (appScreen) appScreen.classList.remove('hidden');

      // Update user avatar & name in UI
      const userAvatar = document.querySelectorAll('.user-avatar-img');
      userAvatar.forEach(img => {
        img.src = user.photoURL || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.displayName || user.email || 'Dev')}&backgroundColor=8083ff&textColor=ffffff`;
      });

      const userGreeting = document.getElementById('user-display-greeting');
      if (userGreeting) {
        userGreeting.textContent = `Bem-vindo, ${user.displayName || 'Desenvolvedor'}`;
      }

      // Trigger registered callbacks
      authChangeCallbacks.forEach(cb => cb(user));
    } else {
      if (loginScreen) loginScreen.classList.remove('hidden');
      if (appScreen) appScreen.classList.add('hidden');
      authChangeCallbacks.forEach(cb => cb(null));
    }
  });
}
