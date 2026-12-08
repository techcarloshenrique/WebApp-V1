window.ConfigRelatoriosTab = window.ConfigRelatoriosTab || (() => {
  let listaRelatorios = [];
  let timerPreviewSkeleton = null;

  const LABELS_FOLHA = {
    A4_RETRATO: 'A4 Retrato',
    A4_PAISAGEM: 'A4 Paisagem',
    A5_RETRATO: 'A5 Retrato',
    A5_PAISAGEM: 'A5 Paisagem',
    TERMICA_80MM: 'Térmica 80mm'
  };

  const LABELS_CABECALHO = {
    ESCOLA_PADRAO: 'Aba Escola (Padrão)',
    CAB_SECRETARIA_EDUCACAO: 'Secretaria + Escola',
    CAB_OFICIAL_BRASAO: 'Oficial c/ Brasão',
    CAB_MINIMALISTA: 'Minimalista',
    SEM_CABECALHO: 'Sem Cabeçalho'
  };

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let jaCarregouNestaSessao = false;

  async function init() {
    await carregar(false);
  }

  /**
   * Carrega os relatórios do cache no primeiro acesso ou força busca na API
   * @param {boolean} forcarAtualizacao - true quando o usuário clica em "Atualizar" ou salva/exclui
   */
  async function carregar(forcarAtualizacao = false) {
    const tbody = document.getElementById('cfg-relatorios-tbody');
    if (!tbody) return;

    // 1. Se não for atualização forçada, tenta usar o cache em memória ou localStorage
    if (!forcarAtualizacao) {
      if (jaCarregouNestaSessao && listaRelatorios.length > 0) {
        renderizarTabela();
        return;
      }

      try {
        const cacheLocal = localStorage.getItem('erp_config_relatorios');
        if (cacheLocal) {
          const parsed = JSON.parse(cacheLocal);
          if (Array.isArray(parsed) && parsed.length > 0) {
            listaRelatorios = parsed;
            jaCarregouNestaSessao = true;
            renderizarTabela();
            return;
          }
        }
      } catch (e) {
        // Segue para busca na API se o cache estiver inválido
      }
    }

    // 2. Busca na API (primeiro carregamento sem cache ou clique em "Atualizar")
    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('cfg-relatorios-tbody', 4, ['text', 'text', 'badge', 'short', 'badge', 'short', 'actions']);
    }

    try {
      const res = await erpApiGet({ recurso: 'config_relatorios' });
      if (!res || !res.success) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#ef4444;">${escapeHTML(res?.error || 'Erro ao carregar relatórios.')}</td></tr>`;
        return;
      }

      listaRelatorios = Array.isArray(res.data) ? res.data : [];
      jaCarregouNestaSessao = true;
      localStorage.setItem('erp_config_relatorios', JSON.stringify(listaRelatorios));
      renderizarTabela();

      if (forcarAtualizacao && typeof Toast !== 'undefined') {
        Toast.sucesso('Atualizado', 'Lista de relatórios sincronizada com a planilha.');
      }
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444;">Falha de comunicação com o servidor.</td></tr>';
    }
  }


  function renderizarTabela() {
    const tbody = document.getElementById('cfg-relatorios-tbody');
    if (!tbody) return;

    if (!listaRelatorios.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted); padding:24px;">Nenhum relatório configurado ainda. Clique em "+ Novo Relatório" para cadastrar.</td></tr>';
      return;
    }

    tbody.innerHTML = listaRelatorios.map((rel, idx) => {
      const geraQr = String(rel.gerar_validacao).toUpperCase() === 'SIM';
      const usaTimbrado = String(rel.papel_timbrado).toUpperCase() === 'SIM';
      const caminhoCompleto = `${rel.pasta_padrao || ''}${rel.arquivo_html || ''}`;

      const badgeQr = geraQr
        ? '<span class="erp-badge ativo">SIM (QR Code)</span>'
        : '<span class="erp-badge inativo">NÃO</span>';

      const badgeTimbrado = usaTimbrado
        ? '<span class="erp-badge" style="background:rgba(37,99,235,0.14); color:var(--erp-primary);">SIM</span>'
        : '<span class="erp-badge" style="background:var(--erp-control-bg); color:var(--erp-muted);">NÃO</span>';

      const labelCabecalho = usaTimbrado
        ? '<span style="color:var(--erp-muted); font-style:italic;">Oculto (Timbrado)</span>'
        : escapeHTML(LABELS_CABECALHO[rel.cabecalho_modelo] || rel.cabecalho_modelo || 'Aba Escola');

      return `
        <tr>
          <td>
            <strong>${escapeHTML(rel.nome_relatorio)}</strong><br>
            <small style="color:var(--erp-muted); font-family:monospace;">Chave: ${escapeHTML(rel.chave_relatorio)}</small>
          </td>
          <td style="font-family:monospace; font-size:0.84rem;">${escapeHTML(caminhoCompleto)}</td>
          <td>${badgeQr}</td>
          <td>${escapeHTML(LABELS_FOLHA[rel.modelo_folha] || rel.modelo_folha || 'A4 Retrato')}</td>
          <td>${badgeTimbrado}</td>
          <td>${labelCabecalho}</td>
          <td style="text-align:right; white-space:nowrap;">
            <button type="button" class="erp-btn sm edit" onclick="ConfigRelatoriosTab.editar(${idx})">Editar</button>
            <button type="button" class="erp-btn sm danger" onclick="ConfigRelatoriosTab.excluir('${escapeHTML(rel.id)}', '${escapeHTML(rel.nome_relatorio)}')">Excluir</button>
          </td>
        </tr>
      `;
    }).join('');
  }
  function obterHtmlSkeletonPreview() {
    if (!document.getElementById('cfg-preview-skeleton-style')) {
      const style = document.createElement('style');
      style.id = 'cfg-preview-skeleton-style';
      style.textContent = `
        @keyframes erpShimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        .erp-skel-bar {
          background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
          background-size: 200% 100%;
          animation: erpShimmer 1.1s infinite linear;
          border-radius: 4px;
        }
      `;
      document.head.appendChild(style);
    }

    return `
      <div style="display: flex; align-items: center; gap: 12px; padding: 6px 4px;">
        <div class="erp-skel-bar" style="width: 48px; height: 48px; border-radius: 8px; flex-shrink: 0;"></div>
        <div style="flex: 1; display: flex; flex-direction: column; gap: 7px;">
          <div class="erp-skel-bar" style="width: 68%; height: 13px;"></div>
          <div class="erp-skel-bar" style="width: 45%; height: 10px;"></div>
          <div class="erp-skel-bar" style="width: 85%; height: 9px;"></div>
        </div>
      </div>
    `;
  }

  async function garantirDadosEscola() {
    try {
      const cache = localStorage.getItem('erp_escola');
      if (cache) {
        const parsed = JSON.parse(cache);
        if (parsed && parsed.nome) return parsed;
      }
      if (typeof erpApiGet === 'function') {
        const res = await erpApiGet({ recurso: 'escola' });
        if (res && res.success && res.data) {
          localStorage.setItem('erp_escola', JSON.stringify(res.data));
          return res.data;
        }
      }
    } catch (e) {
      // Segue com fallback padrão se offline
    }
    return {};
  }

  async function atualizarPreviewCabecalho(comSkeleton = false) {
    const previewBox = document.getElementById('cfg-rel-preview-box');
    const selectCab = document.getElementById('cfg-rel-cabecalho');
    const checkTimbrado = document.getElementById('cfg-rel-timbrado');
    if (!previewBox || !selectCab) return;

    if (timerPreviewSkeleton) {
      clearTimeout(timerPreviewSkeleton);
      timerPreviewSkeleton = null;
    }

    if (comSkeleton) {
      previewBox.innerHTML = obterHtmlSkeletonPreview();
    }

    const esc = await garantirDadosEscola();

    const renderizar = () => {
      if (checkTimbrado && checkTimbrado.checked) {
        previewBox.innerHTML = `
          <div style="border: 1.5px dashed #94a3b8; border-radius: 6px; padding: 16px; text-align: center; color: #64748b; font-size: 12px; background: #f8fafc;">
            📄 <strong>Espaço reservado para Papel Timbrado físico</strong><br>
            <span style="font-size: 11px;">O cabeçalho digital ficará oculto na impressão.</span>
          </div>
        `;
        return;
      }

      const modelo = selectCab.value;
      if (modelo === 'SEM_CABECALHO') {
        previewBox.innerHTML = `
          <div style="padding: 16px; text-align: center; color: #64748b; font-size: 12px; font-style: italic;">
            Documento será impresso sem cabeçalho superior.
          </div>
        `;
        return;
      }

      const nome = escapeHTML(esc.nome || 'E.M.T.P PROFESSOR FRANCISCO DE MELO JABORANDI');
      const sub = escapeHTML(esc.subtitulo || 'Pré Escola • Educação Infantil • Ensino Fundamental I');
      const end = escapeHTML(esc.endereco || 'Av. Governador Leonel Brizola, 198 • Fortaleza - CE');
      const cnpj = esc.cnpj ? `CNPJ: ${escapeHTML(esc.cnpj)}` : 'CNPJ: 00.000.000/0001-00';
      const inep = esc.inep ? `INEP: ${escapeHTML(esc.inep)}` : 'INEP: 23070013';
      const tel = esc.telefone ? `Tel: ${escapeHTML(esc.telefone)}` : '';
      const contato = [cnpj, inep, tel].filter(Boolean).join(' • ');
      const temLogo = esc.logo && (esc.logo.startsWith('http') || esc.logo.startsWith('data:image'));

      const logoHtml = temLogo
        ? `<img src="${escapeHTML(esc.logo)}" alt="Logo" style="width: 48px; height: 48px; object-fit: contain; border-radius: 6px;" />`
        : `<div style="width: 48px; height: 48px; border-radius: 8px; background: #1e3a8a; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 18px; flex-shrink: 0;">🎓</div>`;

      if (modelo === 'CAB_SECRETARIA_EDUCACAO') {
        previewBox.innerHTML = `
          <div style="border-bottom: 2px solid #0f172a; padding-bottom: 8px; display: flex; align-items: center; justify-content: space-between; gap: 12px; font-family: 'Segoe UI', Arial, sans-serif;">
            <div style="flex: 1;">
              <div style="font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #475569; letter-spacing: 0.5px;">
                PREFEITURA MUNICIPAL &bull; SECRETARIA MUNICIPAL DE EDUCAÇÃO
              </div>
              <div style="margin: 2px 0; font-size: 13px; font-weight: 700; color: #0f172a; text-transform: uppercase;">${nome}</div>
              <div style="font-size: 10px; color: #334155;">${end} &bull; ${contato}</div>
            </div>
            ${logoHtml}
          </div>
        `;
        return;
      }

      if (modelo === 'CAB_OFICIAL_BRASAO') {
        previewBox.innerHTML = `
          <div style="text-align: center; border-bottom: 1.5px solid #334155; padding-bottom: 10px; font-family: 'Segoe UI', Arial, sans-serif;">
            <div style="display: flex; justify-content: center; margin-bottom: 4px;">${logoHtml}</div>
            <div style="font-size: 9px; font-weight: 700; letter-spacing: 1px; color: #475569; text-transform: uppercase;">REPÚBLICA FEDERATIVA DO BRASIL</div>
            <div style="margin: 2px 0; font-size: 13.5px; font-weight: 700; color: #0f172a; text-transform: uppercase;">${nome}</div>
            <div style="font-size: 10px; color: #2563eb; font-weight: 600;">${sub}</div>
            <div style="margin-top: 3px; font-size: 9.5px; color: #475569;">${end} &bull; ${contato}</div>
          </div>
        `;
        return;
      }

      if (modelo === 'CAB_MINIMALISTA') {
        previewBox.innerHTML = `
          <div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; font-family: 'Segoe UI', Arial, sans-serif;">
            <strong style="font-size: 12px; color: #0f172a; text-transform: uppercase;">${nome}</strong>
            <span style="font-size: 9.5px; color: #64748b;">${inep}</span>
          </div>
        `;
        return;
      }

      // ESCOLA_PADRAO (Cabeçalho padrão carregado ao abrir o modal)
      previewBox.innerHTML = `
        <div style="display: flex; align-items: center; gap: 12px; border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 10px 12px; font-family: 'Segoe UI', Arial, sans-serif;">
          ${logoHtml}
          <div style="flex: 1;">
            <div style="font-size: 13px; font-weight: 700; color: #0f172a; text-transform: uppercase;">${nome}</div>
            <div style="margin: 2px 0; font-size: 10px; font-weight: 600; color: #2563eb;">${sub}</div>
            <div style="font-size: 9.5px; color: #475569; line-height: 1.3;">${end}<br>${contato}</div>
          </div>
        </div>
      `;
    };

    if (comSkeleton) {
      timerPreviewSkeleton = setTimeout(renderizar, 280);
    } else {
      renderizar();
    }
  }
  function aoAlternarTimbrado(checkbox) {
    const selectCab = document.getElementById('cfg-rel-cabecalho');
    if (!selectCab) return;

    if (checkbox.checked) {
      selectCab.value = 'SEM_CABECALHO';
      selectCab.disabled = true;
    } else {
      selectCab.disabled = false;
      if (selectCab.value === 'SEM_CABECALHO') {
        selectCab.value = 'ESCOLA_PADRAO';
      }
    }

    atualizarPreviewCabecalho(true);
  }

  async function atualizarComBotao(btn) {
    const botaoEl = btn || document.getElementById('btn-atualizar-relatorios');

    // Se o ButtonManager usar o padrão executar(botao, asyncFn, textoLoading)
    if (typeof ButtonManager !== 'undefined' && typeof ButtonManager.executar === 'function') {
      await ButtonManager.executar(
        botaoEl,
        async () => {
          await carregar(true);
        },
        'Atualizando...'
      );
      return;
    }

    // Se o ButtonManager usar o padrão setLoading / reset (ou loading / restore)
    if (typeof ButtonManager !== 'undefined' && typeof ButtonManager.setLoading === 'function') {
      ButtonManager.setLoading(botaoEl, 'Atualizando...');
      try {
        await carregar(true);
      } finally {
        ButtonManager.reset(botaoEl);
      }
      return;
    }

    // Fallback seguro caso a assinatura do ButtonManager seja diferente
    if (botaoEl) botaoEl.disabled = true;
    try {
      await carregar(true);
    } finally {
      if (botaoEl) botaoEl.disabled = false;
    }
  }


  async function abrirModal(rel = null) {
    const modal = document.getElementById('modal-config-relatorio');
    if (!modal) return;

    document.getElementById('modal-cfg-rel-titulo').textContent = rel
      ? 'Editar Relatório de Impressão'
      : 'Novo Relatório de Impressão';

    document.getElementById('cfg-rel-id').value = rel?.id || '';
    document.getElementById('cfg-rel-nome').value = rel?.nome_relatorio || '';
    document.getElementById('cfg-rel-chave').value = rel?.chave_relatorio || '';
    document.getElementById('cfg-rel-pasta').value = rel?.pasta_padrao || '../pages/';
    document.getElementById('cfg-rel-arquivo').value = rel?.arquivo_html || '';
    document.getElementById('cfg-rel-folha').value = rel?.modelo_folha || 'A4_RETRATO';
    document.getElementById('cfg-rel-cabecalho').value = rel?.cabecalho_modelo || 'ESCOLA_PADRAO';

    const checkValidacao = document.getElementById('cfg-rel-validacao');
    const checkTimbrado = document.getElementById('cfg-rel-timbrado');

    checkValidacao.checked = rel ? String(rel.gerar_validacao).toUpperCase() === 'SIM' : true;
    checkTimbrado.checked = rel ? String(rel.papel_timbrado).toUpperCase() === 'SIM' : false;

    const selectCab = document.getElementById('cfg-rel-cabecalho');
    if (checkTimbrado.checked) {
      selectCab.value = 'SEM_CABECALHO';
      selectCab.disabled = true;
    } else {
      selectCab.disabled = false;
    }

    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('show'));

    // Carrega o cabeçalho padrão imediatamente ao abrir
    await atualizarPreviewCabecalho(false);
  }

  function fecharModal() {
    const modal = document.getElementById('modal-config-relatorio');
    if (!modal) return;
    modal.classList.remove('show');
    modal.style.display = 'none';
  }

  function editar(indice) {
    const rel = listaRelatorios.at(Number(indice));
    if (rel) abrirModal(rel);
  }

  async function salvar(event) {
    event.preventDefault();

    const id = document.getElementById('cfg-rel-id').value.trim();
    const usaTimbrado = document.getElementById('cfg-rel-timbrado').checked;

    const payload = {
      acao: id ? 'editar_config_relatorio' : 'criar_config_relatorio',
      id: id,
      nome_relatorio: document.getElementById('cfg-rel-nome').value.trim(),
      chave_relatorio: document.getElementById('cfg-rel-chave').value.trim().toLowerCase().replace(/\s+/g, '_'),
      pasta_padrao: document.getElementById('cfg-rel-pasta').value.trim(),
      arquivo_html: document.getElementById('cfg-rel-arquivo').value.trim(),
      gerar_validacao: document.getElementById('cfg-rel-validacao').checked ? 'SIM' : 'NAO',
      modelo_folha: document.getElementById('cfg-rel-folha').value,
      papel_timbrado: usaTimbrado ? 'SIM' : 'NAO',
      cabecalho_modelo: usaTimbrado ? 'SEM_CABECALHO' : document.getElementById('cfg-rel-cabecalho').value
    };

    fecharModal();
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando configuração...');

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Salvo', res.message || 'Relatório configurado com sucesso.');
        await carregar(true);
      } else if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro ao Salvar', res?.error || 'Não foi possível salvar a configuração.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }

  async function excluir(id, nome) {
    const confirmou = await ModalAlert.confirmar(
      'Excluir Configuração',
      `Deseja remover o relatório "${nome}" do catálogo?`,
      'Sim, excluir',
      'Cancelar'
    );
    if (!confirmou) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Excluindo...');
    try {
      const res = await erpApiPost({ acao: 'excluir_config_relatorio', id });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Removido', res.message || 'Configuração removida.');
        await carregar(true);
      } else if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro', res?.error || 'Falha ao excluir.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }

  return {
    init,
    carregar,
    abrirModal,
    fecharModal,
    editar,
    salvar,
    excluir,
    aoAlternarTimbrado,
    atualizarPreviewCabecalho,
    atualizarComBotao
  };
})();
