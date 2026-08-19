import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, auth } from './firebase-config.js';
import { createDocument, getCollection, deleteDocument } from './firestore.js';
import { showToast } from './utils.js';

export async function initSettings() {
  const user = auth.currentUser;
  if (!user) return;

  try {
    const settingsDocRef = doc(db, 'settings', user.uid);
    const snap = await getDoc(settingsDocRef);
    if (snap.exists()) {
      const data = snap.data();
      populateSettingsForm(data);
    }
  } catch (e) {
    console.warn('Error loading user settings:', e);
  }

  const form = document.getElementById('form-settings');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const currentUser = auth.currentUser;
      if (!currentUser) return;

      const payload = {
        developerName: document.getElementById('settings-dev-name').value.trim(),
        brandName: document.getElementById('settings-brand-name').value.trim(),
        document: document.getElementById('settings-doc').value.trim(),
        email: document.getElementById('settings-email').value.trim(),
        phone: document.getElementById('settings-phone').value.trim(),
        whatsapp: document.getElementById('settings-whatsapp').value.trim(),
        city: document.getElementById('settings-city').value.trim(),
        address: document.getElementById('settings-address').value.trim(),
        logoUrl: document.getElementById('settings-logo-url').value.trim(),
        avatarUrl: document.getElementById('settings-avatar-url').value.trim(),
        defaultSiteValue: Number(document.getElementById('settings-default-site-val').value) || 0,
        defaultMaintenanceValue: Number(document.getElementById('settings-default-maint-val').value) || 0,
        defaultDeadline: document.getElementById('settings-default-deadline').value.trim(),
        defaultChangesCount: document.getElementById('settings-default-changes').value.trim(),
        updatedAt: new Date().toISOString()
      };

      try {
        await setDoc(doc(db, 'settings', currentUser.uid), payload, { merge: true });
        showToast('Configurações salvas com sucesso!', 'success');
      } catch (err) {
        showToast('Erro ao salvar configurações.', 'error');
      }
    };
  }
}

function populateSettingsForm(data) {
  if (!data) return;
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  };

  setVal('settings-dev-name', data.developerName);
  setVal('settings-brand-name', data.brandName);
  setVal('settings-doc', data.document);
  setVal('settings-email', data.email);
  setVal('settings-phone', data.phone);
  setVal('settings-whatsapp', data.whatsapp);
  setVal('settings-city', data.city);
  setVal('settings-address', data.address);
  setVal('settings-logo-url', data.logoUrl);
  setVal('settings-avatar-url', data.avatarUrl);
  setVal('settings-default-site-val', data.defaultSiteValue);
  setVal('settings-default-maint-val', data.defaultMaintenanceValue);
  setVal('settings-default-deadline', data.defaultDeadline);
  setVal('settings-default-changes', data.defaultChangesCount);
}

// Seed Realistic Sample Data for testing all platform features
window.seedSampleData = async function() {
  if (!confirm('Deseja popular a plataforma com dados de demonstração (leads, clientes, contratos, projetos, faturas e tarefas)?')) {
    return;
  }

  try {
    showToast('Gerando dados de demonstração...', 'info');

    // 1. Leads
    const l1 = await createDocument('leads', {
      companyName: 'Clínica Odontológica Sorriso Real',
      niche: 'Saúde / Odontologia',
      instagram: '@sorrisoreal.odonto',
      whatsapp: '11988887777',
      email: 'contato@sorrisoreal.com.br',
      city: 'São Paulo - SP',
      currentSite: 'Não possui',
      status: 'Demo Criada',
      origin: 'Prospecção Instagram',
      estimatedValue: 7500,
      nextAction: 'Apresentar Demo via WhatsApp amanhã às 14h',
      notes: 'Consultório com 4 dentistas querendo captação de implantes.'
    });

    const l2 = await createDocument('leads', {
      companyName: 'Dr. Roberto Almeida - Cirurgia Plástica',
      niche: 'Medicina Premium',
      instagram: '@dr.robertoalmeida',
      whatsapp: '21977776666',
      email: 'contato@drroberto.com.br',
      city: 'Rio de Janeiro - RJ',
      currentSite: 'Site desatualizado em WordPress antigo',
      status: 'Proposta Enviada',
      origin: 'Google Ads',
      estimatedValue: 12000,
      nextAction: 'Follow-up da proposta comercial',
      notes: 'Interessado em redesign completo e agendamento online.'
    });

    const l3 = await createDocument('leads', {
      companyName: 'Academia IronFit',
      niche: 'Fitness & Esporte',
      instagram: '@ironfit.gym',
      whatsapp: '11966665555',
      email: 'gestao@ironfit.com.br',
      city: 'Campinas - SP',
      currentSite: '',
      status: 'Novo',
      origin: 'Indicação',
      estimatedValue: 6000,
      nextAction: 'Qualificar necessidades',
      notes: 'Abrindo 2ª unidade.'
    });

    // 2. Clients
    const c1 = await createDocument('clients', {
      companyName: 'Studio Pilates Viver Bem',
      responsibleName: 'Dra. Camila Vasconcelos',
      document: '12.345.678/0001-90',
      phone: '11999998888',
      whatsapp: '11999998888',
      email: 'camila@viverbempilates.com.br',
      address: 'Alameda Santos, 1200 - Jardins, São Paulo - SP',
      status: 'Ativo',
      category: 'Saúde & Bem Estar',
      notes: 'Cliente super pontual. Contrato assinado e mensalidade ativa.'
    });

    const c2 = await createDocument('clients', {
      companyName: 'Advocacia Martins & Prado',
      responsibleName: 'Dr. Leonardo Martins',
      document: '98.765.432/0001-11',
      phone: '11977774444',
      whatsapp: '11977774444',
      email: 'leonardo@martinsprado.adv.br',
      address: 'Av. Brigadeiro Faria Lima, 2500 - Itaim Bibi, São Paulo - SP',
      status: 'Ativo',
      category: 'Jurídico',
      notes: 'Site corporativo e blog de artigos jurídicos.'
    });

    // 3. Projects
    const p1 = await createDocument('projects', {
      clientId: c1.id,
      title: 'Portal Institucional & Agendamento Pilates',
      type: 'Website Institucional + SPA',
      value: 8500,
      status: 'Desenvolvimento',
      progress: 65,
      deadline: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
      repositoryUrl: 'https://github.com/developer/viver-bem-pilates',
      previewUrl: 'https://viver-bem-demo.pages.dev',
      description: 'Landing page de alta conversão, página de planos e sistema de agendamento integrado ao WhatsApp.'
    });

    const p2 = await createDocument('projects', {
      clientId: c2.id,
      title: 'Plataforma Jurídica Martins & Prado',
      type: 'Portal Corporativo',
      value: 14000,
      status: 'Design',
      progress: 30,
      deadline: new Date(Date.now() + 25 * 86400000).toISOString().split('T')[0],
      repositoryUrl: 'https://github.com/developer/martins-prado-adv',
      previewUrl: '',
      description: 'Design moderno, institucional com áreas de atuação e blog.'
    });

    // 4. Payments
    await createDocument('payments', {
      clientId: c1.id,
      projectId: p1.id,
      description: 'Entrada 50% - Desenvolvimento Site Pilates',
      type: 'Entrada',
      value: 4250,
      dueDate: new Date(Date.now() - 5 * 86400000).toISOString().split('T')[0],
      paidAt: new Date(Date.now() - 5 * 86400000).toISOString(),
      status: 'Pago',
      notes: 'Pix recebido'
    });

    await createDocument('payments', {
      clientId: c1.id,
      projectId: p1.id,
      description: 'Saldo Final 50% - Entrega do Site Pilates',
      type: 'Pagamento final',
      value: 4250,
      dueDate: new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
      status: 'Pendente',
      notes: 'Cobrar na aprovação final'
    });

    await createDocument('payments', {
      clientId: c2.id,
      projectId: p2.id,
      description: 'Entrada 50% - Portal Martins & Prado',
      type: 'Entrada',
      value: 7000,
      dueDate: new Date(Date.now() - 2 * 86400000).toISOString().split('T')[0],
      paidAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      status: 'Pago',
      notes: 'Transferência bancária'
    });

    await createDocument('payments', {
      clientId: c1.id,
      description: 'Manutenção Mensal - Mês Atual',
      type: 'Manutenção',
      value: 450,
      dueDate: new Date(Date.now() + 10 * 86400000).toISOString().split('T')[0],
      status: 'Pendente',
      notes: 'Cobrança recorrente'
    });

    // 5. Maintenance Plans
    await createDocument('maintenancePlans', {
      clientId: c1.id,
      planName: 'Plano Pro Suporte & Otimização',
      monthlyValue: 450,
      billingDay: 10,
      includedMinutes: 120,
      usedMinutes: 30,
      status: 'Ativo',
      startDate: new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0],
      requestHistory: [
        {
          description: 'Atualização de fotos da nova sala e ajuste de horários de aula',
          minutes: 30,
          date: new Date(Date.now() - 10 * 86400000).toISOString(),
          status: 'Concluído'
        }
      ]
    });

    // 6. Domains & Hosting
    await createDocument('domains', {
      clientId: c1.id,
      domain: 'viverbempilates.com.br',
      registrar: 'Registro.br',
      renewalDate: new Date(Date.now() + 180 * 86400000).toISOString().split('T')[0],
      annualCost: 40,
      status: 'Ativo',
      dnsNotes: 'DNS apontados para Cloudflare (SSL automático, CDN e proteção DDoS).'
    });

    await createDocument('hosting', {
      clientId: c1.id,
      provider: 'Cloudflare Pages / FastEdge',
      siteUrl: 'https://viverbempilates.com.br',
      repositoryUrl: 'https://github.com/developer/viver-bem-pilates',
      plan: 'Cloudflare Pages Free Tier',
      cost: 0,
      notes: 'Deploy contínuo via GitHub main branch.'
    });

    // 7. Demos
    await createDocument('demos', {
      companyName: 'Clínica Odontológica Sorriso Real',
      leadId: l1.id,
      niche: 'Odontologia',
      instagram: '@sorrisoreal.odonto',
      demoUrl: 'https://odonto-demo-preview.pages.dev',
      repositoryUrl: 'https://github.com/developer/demo-odonto-template',
      status: 'Pronta'
    });

    // 8. Tasks
    await createDocument('tasks', {
      title: 'Finalizar integração do formulário de contato Studio Pilates',
      clientId: c1.id,
      projectId: p1.id,
      dueDate: new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0],
      priority: 'Alta',
      status: 'Pendente',
      description: 'Conectar endpoint do form e disparo de WhatsApp.'
    });

    await createDocument('tasks', {
      title: 'Apresentar protótipo Figma para Dr. Leonardo',
      clientId: c2.id,
      projectId: p2.id,
      dueDate: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
      priority: 'Urgente',
      status: 'Pendente',
      description: 'Reunião via Google Meet às 16h.'
    });

    await createDocument('tasks', {
      title: 'Gravar vídeo demonstrativo da Demo Odonto para enviar no WhatsApp',
      leadId: l1.id,
      dueDate: new Date(Date.now() + 1 * 86400000).toISOString().split('T')[0],
      priority: 'Normal',
      status: 'Pendente',
      description: 'Loom de 1 min mostrando responsividade no celular.'
    });

    showToast('Dados de demonstração gerados com sucesso!', 'success');
  } catch (error) {
    console.error('Error seeding demo data:', error);
    showToast('Erro ao popular dados de demonstração.', 'error');
  }
};
