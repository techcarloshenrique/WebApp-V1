const EscolaPage = (() => {
  const CHAVE_STORAGE = 'erp_escola';

  const PADRAO = {
    nome: 'ESCOLA DE ENSINO FUNDAMENTAL E MÉDIO EXEMPLO',
    subtitulo: 'Educação Infantil • Ensino Fundamental • Ensino Médio',
    cnpj: '00.000.000/0001-00',
    inep: '23000000',
    telefone: '(85) 3000-0000',
    email: 'secretaria@escolaexemplo.com.br',
    endereco: 'Rua Exemplo, nº 123 - Conjunto Palmeiras, Fortaleza - CE • CEP: 60870-000',
    logo: ''
  };

  function obterDadosSalvos() {
    try {
      const raw = localStorage.getItem(CHAVE_STORAGE);
      return raw ? { ...PADRAO, ...JSON.parse(raw) } : { ...PADRAO };
    } catch (e) {
      return { ...PADRAO };
    }
  }

  async function init() {
    let dados = obterDadosSalvos();

    LoadingOverlay.mostrar('Carregando dados da escola...');
    try {
      const res = await erpApiGet({ recurso: 'escola' });
      if (res && res.success && res.data && res.data.nome) {
        dados = { ...PADRAO, ...res.data };
        localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados));
      }
    } catch (e) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aviso', 'Exibindo dados em cache local.');
    } finally {
      LoadingOverlay.ocultar();
    }

    document.getElementById('escola-nome').value = dados.nome || '';
    document.getElementById('escola-subtitulo').value = dados.subtitulo || '';
    document.getElementById('escola-cnpj').value = dados.cnpj || '';
    document.getElementById('escola-inep').value = dados.inep || '';
    document.getElementById('escola-telefone').value = dados.telefone || '';
    document.getElementById('escola-email').value = dados.email || '';
    document.getElementById('escola-endereco').value = dados.endereco || '';
    document.getElementById('escola-logo').value = dados.logo || '';

    const mapaCampos = {
      'escola-nome': dados.nome || '',
      'escola-subtitulo': dados.subtitulo || '',
      'escola-cnpj': dados.cnpj || '',
      'escola-inep': dados.inep || '',
      'escola-telefone': dados.telefone || '',
      'escola-email': dados.email || '',
      'escola-endereco': dados.endereco || '',
      'escola-logo': dados.logo || ''
    };

    // Se o formulário não estiver na tela atual, interrompe sem gerar erro
    if (!document.getElementById('form-escola')) return;

    Object.entries(mapaCampos).forEach(([idCampo, valor]) => {
      const el = document.getElementById(idCampo);
      if (el) el.value = valor;
    });

    atualizarPreview();
  }

  function atualizarPreview() {
    const nome = document.getElementById('escola-nome')?.value.trim() || PADRAO.nome;
    const sub = document.getElementById('escola-subtitulo')?.value.trim() || '';
    const cnpj = document.getElementById('escola-cnpj')?.value.trim() || '-';
    const inep = document.getElementById('escola-inep')?.value.trim() || '-';
    const tel = document.getElementById('escola-telefone')?.value.trim() || '-';
    const email = document.getElementById('escola-email')?.value.trim() || '-';
    const end = document.getElementById('escola-endereco')?.value.trim() || '-';
    const logo = document.getElementById('escola-logo')?.value.trim() || '';

    document.getElementById('escola-preview-nome').textContent = nome;
    document.getElementById('escola-preview-sub').textContent = sub;
    document.getElementById('escola-preview-end').textContent = end;
    document.getElementById('escola-preview-contato').textContent =
      `CNPJ: ${cnpj} • INEP: ${inep} • Tel: ${tel} • ${email}`;

    const logoBox = document.getElementById('escola-preview-logo-box');
    if (logoBox) {
      if (logo.startsWith('http') || logo.startsWith('data:image')) {
        logoBox.style.background = '#ffffff';
        logoBox.style.border = '1px solid var(--erp-border)';
        logoBox.innerHTML = `<img src="${logo}" alt="Logo" style="width:100%; height:100%; object-fit:contain; padding:4px;">`;
      } else {
        logoBox.style.background = '#1e3a8a';
        logoBox.style.border = 'none';
        logoBox.innerHTML = `
          <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
            <path d="M6 12v5c3 3 9 3 12 0v-5"/>
          </svg>
        `;
      }
    }
  }

  function lerArquivoLogo(event) {
    const file = event.target.files?.item(0);
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        // Redimensiona para no máximo 220px para manter leve no banco/planilha
        const canvas = document.createElement('canvas');
        const max = 220;
        const escala = Math.min(1, max / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * escala);
        canvas.height = Math.round(img.height * escala);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

        document.getElementById('escola-logo').value = canvas.toDataURL('image/png');
        atualizarPreview();
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  function limparLogo() {
    document.getElementById('escola-logo').value = '';
    const fileInput = document.getElementById('escola-logo-file');
    if (fileInput) fileInput.value = '';
    atualizarPreview();
  }

  async function salvar(event) {
    event.preventDefault();
    const dados = {
      nome: document.getElementById('escola-nome').value.trim(),
      subtitulo: document.getElementById('escola-subtitulo').value.trim(),
      cnpj: document.getElementById('escola-cnpj').value.trim(),
      inep: document.getElementById('escola-inep').value.trim(),
      telefone: document.getElementById('escola-telefone').value.trim(),
      email: document.getElementById('escola-email').value.trim(),
      endereco: document.getElementById('escola-endereco').value.trim(),
      logo: document.getElementById('escola-logo').value.trim()
    };

    LoadingOverlay.mostrar('Atualizando dados da escola...');
    try {
      const res = await erpApiPost({ acao: 'salvar_dados_escola', ...dados });
      LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Salvar', res?.error || 'Não foi possível gravar na planilha.');
        else await ModalAlert.erro('Erro ao Salvar', res?.error || 'Não foi possível gravar na planilha.');
        return;
      }

      localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados));

      if (typeof Toast !== 'undefined') Toast.sucesso('Sucesso', res.message || 'Configurações atualizadas com sucesso!');
      else await ModalAlert.sucesso('Sucesso', res.message || 'Configurações atualizadas!');
    } catch (e) {
      LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      else await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return { init, atualizarPreview, lerArquivoLogo, limparLogo, salvar, obterDadosSalvos };
})();
