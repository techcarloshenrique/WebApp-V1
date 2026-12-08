const ImpressaoManager = (() => {
  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Busca a configuração de um relatório específico pela chave (ex: 'decl_matricula')
   */
  async function obterConfigRelatorio(chaveRelatorio) {
    let lista = [];
    try {
      const cache = localStorage.getItem('erp_config_relatorios');
      if (cache) lista = JSON.parse(cache);
    } catch (e) {
      lista = [];
    }

    let encontrado = lista.find(r => String(r.chave_relatorio).trim() === chaveRelatorio);

    // Se não achou no cache, consulta a API para sincronizar
    if (!encontrado && typeof erpApiGet === 'function') {
      try {
        const res = await erpApiGet({ recurso: 'config_relatorios' });
        if (res && res.success && Array.isArray(res.data)) {
          lista = res.data;
          localStorage.setItem('erp_config_relatorios', JSON.stringify(lista));
          encontrado = lista.find(r => String(r.chave_relatorio).trim() === chaveRelatorio);
        }
      } catch (e) {
        // Segue com fallback padrão se falhar
      }
    }

    return encontrado || null;
  }

  /**
   * Gera o CSS de @page conforme o modelo de folha cadastrado
   */
  function gerarCssFolha(modeloFolha) {
    const mapaFolhas = {
      A4_RETRATO: '@page { size: A4 portrait; margin: 14mm 16mm; }',
      A4_PAISAGEM: '@page { size: A4 landscape; margin: 12mm 14mm; }',
      A5_RETRATO: '@page { size: A5 portrait; margin: 10mm 12mm; }',
      A5_PAISAGEM: '@page { size: A5 landscape; margin: 10mm 12mm; }',
      TERMICA_80MM: '@page { size: 80mm auto; margin: 4mm; } body { width: 72mm; padding: 4px !important; font-size: 11px !important; }'
    };
    return mapaFolhas[modeloFolha] || mapaFolhas.A4_RETRATO;
  }

  /**
   * Monta o HTML dos modelos pré-configurados de cabeçalho
   */
  function gerarHtmlCabecalho(modeloCabecalho, escola) {
    const esc = escola || {};
    const nome = escapeHTML(esc.nome || 'INSTITUIÇÃO DE ENSINO');
    const sub = escapeHTML(esc.subtitulo || '');
    const end = escapeHTML(esc.endereco || '');
    const cnpj = esc.cnpj ? `CNPJ: ${escapeHTML(esc.cnpj)}` : '';
    const inep = esc.inep ? `INEP: ${escapeHTML(esc.inep)}` : '';
    const tel = esc.telefone ? `Tel: ${escapeHTML(esc.telefone)}` : '';
    const contato = [cnpj, inep, tel].filter(Boolean).join(' • ');
    const temLogo = esc.logo && (esc.logo.startsWith('http') || esc.logo.startsWith('data:image'));

    if (modeloCabecalho === 'CAB_SECRETARIA_EDUCACAO') {
      return `
        <div style="border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 18px; display: flex; align-items: center; justify-content: space-between; gap: 14px;">
          <div style="flex: 1;">
            <div style="font-size: 10.5px; font-weight: 700; text-transform: uppercase; color: #475569; letter-spacing: 0.5px;">
              PREFEITURA MUNICIPAL &bull; SECRETARIA MUNICIPAL DE EDUCAÇÃO
            </div>
            <h2 style="margin: 3px 0; font-size: 15px; color: #0f172a; text-transform: uppercase;">${nome}</h2>
            <p style="margin: 0; font-size: 10.5px; color: #334155;">${end} ${contato ? '• ' + contato : ''}</p>
          </div>
          ${temLogo ? `<img src="${escapeHTML(esc.logo)}" alt="Logo" style="width: 56px; height: 56px; object-fit: contain;" />` : ''}
        </div>
      `;
    }

    if (modeloCabecalho === 'CAB_OFICIAL_BRASAO') {
      return `
        <div style="text-align: center; border-bottom: 1.5px solid #334155; padding-bottom: 12px; margin-bottom: 20px;">
          ${temLogo ? `<img src="${escapeHTML(esc.logo)}" alt="Brasão" style="width: 58px; height: 58px; object-fit: contain; margin-bottom: 6px;" />` : ''}
          <div style="font-size: 10px; font-weight: 700; letter-spacing: 1px; color: #475569; text-transform: uppercase;">REPÚBLICA FEDERATIVA DO BRASIL</div>
          <h2 style="margin: 3px 0; font-size: 16px; color: #0f172a; text-transform: uppercase;">${nome}</h2>
          ${sub ? `<div style="font-size: 11px; color: #2563eb; font-weight: 600;">${sub}</div>` : ''}
          <p style="margin: 4px 0 0 0; font-size: 10.5px; color: #475569;">${end} ${contato ? '• ' + contato : ''}</p>
        </div>
      `;
    }

    if (modeloCabecalho === 'CAB_MINIMALISTA') {
      return `
        <div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 16px;">
          <strong style="font-size: 13px; color: #0f172a; text-transform: uppercase;">${nome}</strong>
          <span style="font-size: 10px; color: #64748b;">${inep || cnpj}</span>
        </div>
      `;
    }

    return null; // ESCOLA_PADRAO mantém o cabeçalho original do HTML
  }
  /**
   * Abre o relatório aplicando todas as regras configuradas
   * @param {string} chaveRelatorio - Chave cadastrada em Config > Relatórios (ex: 'decl_matricula')
   * @param {Object} opcoes - { storageKey, payload, titular, matricula, detalhes, fallbackArquivo }
   */
  async function abrir(chaveRelatorio, opcoes = {}) {
    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando parâmetros do relatório...');
    }

    try {
      const cfg = await obterConfigRelatorio(chaveRelatorio);
      const nomeDocumento = cfg?.nome_relatorio || opcoes.nomeDocumento || 'Documento Oficial';
      const geraValidacao = cfg ? String(cfg.gerar_validacao).toUpperCase() === 'SIM' : true;

      // 1. Gera o selo QR Code se a flag estiver ativada
      let seloAutenticacao = null;
      if (geraValidacao && typeof DocumentoAutenticacao !== 'undefined' && opcoes.titular) {
        if (typeof LoadingOverlay !== 'undefined') {
          LoadingOverlay.mostrar('Gerando selo de autenticidade...');
        }
        seloAutenticacao = await DocumentoAutenticacao.gerarSelo({
          tipoDocumento: nomeDocumento,
          titular: opcoes.titular,
          matricula: opcoes.matricula || '',
          detalhes: opcoes.detalhes || ''
        });
        if (!seloAutenticacao) {
          if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
          return;
        }
      }

      // 2. Busca dados da escola
      let dadosEscola = null;
      try {
        const cacheEsc = localStorage.getItem('erp_escola');
        if (cacheEsc) {
          dadosEscola = JSON.parse(cacheEsc);
        } else if (typeof erpApiGet === 'function') {
          const resEsc = await erpApiGet({ recurso: 'escola' });
          if (resEsc && resEsc.success && resEsc.data) {
            dadosEscola = resEsc.data;
            localStorage.setItem('erp_escola', JSON.stringify(dadosEscola));
          }
        }
      } catch (e) {
        dadosEscola = null;
      }

      // 3. Salva payload + configurações de layout no localStorage
      const chaveStorage = opcoes.storageKey || 'erp_print_payload';
      const payloadFinal = {
        ...(opcoes.payload || {}),
        escola: dadosEscola,
        autenticacao: seloAutenticacao,
        configImpressao: cfg || {
          modelo_folha: 'A4_RETRATO',
          papel_timbrado: 'NAO',
          cabecalho_modelo: 'ESCOLA_PADRAO',
          gerar_validacao: 'SIM'
        }
      };
      localStorage.setItem(chaveStorage, JSON.stringify(payloadFinal));

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      // 4. Monta o caminho completo (pasta_padrao + arquivo_html)
      const pasta = cfg?.pasta_padrao || '../pages/';
      const arquivo = cfg?.arquivo_html || opcoes.fallbackArquivo || '';
      if (!arquivo) {
        if (typeof ModalAlert !== 'undefined') {
          await ModalAlert.erro('Configuração Ausente', `Nenhum arquivo HTML definido para o relatório "${chaveRelatorio}".`);
        }
        return;
      }

      const urlDestino = `${pasta}${arquivo}?t=${Date.now()}`;
      const largura = window.screen.availWidth || 1280;
      const altura = window.screen.availHeight || 800;

      const janela = window.open(
        urlDestino,
        '_blank',
        `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
      );

      if (janela) {
        janela.moveTo(0, 0);
        janela.resizeTo(largura, altura);

        // Injeta dinamicamente o estilo da folha, papel timbrado e cabeçalho após o load da página
        janela.addEventListener('load', () => {
          aplicarLayoutNaJanela(janela, payloadFinal);
        });
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro na Impressão', err.message || 'Falha ao preparar documento.');
      }
    }
  }

  /**
   * Aplica folha, papel timbrado, cabeçalho e rodapé QR Code na janela aberta
   */
  function aplicarLayoutNaJanela(win, payload) {
    try {
      const doc = win.document;
      const cfg = payload.configImpressao || {};

      // A) Aplica tamanho e orientação da folha (@page)
      const styleFolha = doc.createElement('style');
      styleFolha.textContent = gerarCssFolha(cfg.modelo_folha);
      doc.head.appendChild(styleFolha);

      // B) Aplica Papel Timbrado ou Modelo de Cabeçalho
      const headerEl = doc.querySelector('.school-header');
      if (headerEl) {
        if (String(cfg.papel_timbrado).toUpperCase() === 'SIM') {
          headerEl.style.visibility = 'hidden';
          headerEl.style.height = '32mm'; // Reserva margem superior para o timbre físico
          headerEl.style.border = 'none';
          headerEl.style.background = 'transparent';
        } else if (cfg.cabecalho_modelo === 'SEM_CABECALHO') {
          headerEl.style.display = 'none';
        } else if (cfg.cabecalho_modelo && cfg.cabecalho_modelo !== 'ESCOLA_PADRAO') {
          const htmlCustom = gerarHtmlCabecalho(cfg.cabecalho_modelo, payload.escola);
          if (htmlCustom) {
            headerEl.outerHTML = htmlCustom;
          }
        }
      }

      // C) Trata o Rodapé (QR Code se SIM, ou limpa o rodapé de validação se NÃO)
      const footerEl = doc.querySelector('.doc-footer');
      if (footerEl) {
        if (payload.autenticacao && payload.autenticacao.htmlRodape) {
          footerEl.style.borderTop = 'none';
          footerEl.style.paddingTop = '0';
          footerEl.innerHTML = payload.autenticacao.htmlRodape;
        } else if (String(cfg.gerar_validacao).toUpperCase() === 'NAO') {
          footerEl.innerHTML = `Documento emitido eletronicamente pelo NexusERP em ${new Date().toLocaleString('pt-BR')}`;
        }
      }
    } catch (e) {
      // Silencioso caso a página já tenha tratado internamente
    }
  }

  return {
    abrir,
    obterConfigRelatorio,
    aplicarLayoutNaJanela
  };
})();
