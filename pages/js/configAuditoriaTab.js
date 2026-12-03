window.ConfigAuditoriaTab = window.ConfigAuditoriaTab || (() => {
  'use strict';

  const CACHE_KEY = 'erp_auditoria_cache';
  const ITENS_POR_PAGINA = 20;

  let estado = {
    pagina: 1,
    totalPaginas: 1,
    totalRegistros: 0,
    itensAtuais: [],
    carregando: false
  };

  const els = {};

  function mapearElementos() {
    els.tbody = document.getElementById('tbody-auditoria');
    els.busca = document.getElementById('auditoria-busca');
    els.filtroStatus = document.getElementById('auditoria-filtro-status');
    els.data = document.getElementById('auditoria-data');
    els.btnFiltrar = document.getElementById('btn-filtrar-auditoria');
    els.btnLimpar = document.getElementById('btn-limpar-auditoria');
    els.btnAtualizar = document.getElementById('btn-atualizar-auditoria');
    els.btnExpurgo = document.getElementById('btn-expurgo-manual-lixeira');
    els.infoPaginacao = document.getElementById('auditoria-info-paginacao');
    els.btnAnterior = document.getElementById('btn-auditoria-anterior');
    els.btnProximo = document.getElementById('btn-auditoria-proximo');
  }

  function registrarEventos() {
    if (els.btnFiltrar) {
      els.btnFiltrar.addEventListener('click', () => {
        estado.pagina = 1;
        carregarLogs(true);
      });
    }

    if (els.busca) {
      els.busca.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          estado.pagina = 1;
          carregarLogs(true);
        }
      });
    }

    if (els.btnLimpar) {
      els.btnLimpar.addEventListener('click', () => {
        if (els.busca) els.busca.value = '';
        if (els.filtroStatus) els.filtroStatus.value = '';
        if (els.data) els.data.value = '';
        estado.pagina = 1;
        carregarLogs(true);
      });
    }

    if (els.btnAtualizar) {
      els.btnAtualizar.addEventListener('click', () => {
        limparCachesAuditoria();
        carregarLogs(true);
      });
    }

    if (els.btnAnterior) {
      els.btnAnterior.addEventListener('click', () => {
        if (estado.pagina > 1 && !estado.carregando) {
          estado.pagina--;
          carregarLogs(false);
        }
      });
    }

    if (els.btnProximo) {
      els.btnProximo.addEventListener('click', () => {
        if (estado.pagina < estado.totalPaginas && !estado.carregando) {
          estado.pagina++;
          carregarLogs(false);
        }
      });
    }

    if (els.btnExpurgo) {
      els.btnExpurgo.addEventListener('click', confirmarExpurgoManual);
    }
  }

  function limparCachesAuditoria() {
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith(CACHE_KEY)) sessionStorage.removeItem(k);
    });
  }

  function obterFiltrosAtuais() {
    return {
      pagina: estado.pagina,
      itensPorPagina: ITENS_POR_PAGINA,
      busca: els.busca ? els.busca.value.trim() : '',
      status: els.filtroStatus ? els.filtroStatus.value : '',
      data: els.data ? els.data.value : ''
    };
  }

  function gerarChaveCache(filtros) {
    return `${CACHE_KEY}_${JSON.stringify(filtros)}`;
  }

  async function carregarLogs(forcarRede = false) {
    if (estado.carregando || !els.tbody) return;

    const filtros = obterFiltrosAtuais();
    const chaveCache = gerarChaveCache(filtros);

    if (!forcarRede) {
      const cacheStr = sessionStorage.getItem(chaveCache);
      if (cacheStr) {
        try {
          renderizarTabela(JSON.parse(cacheStr));
          return;
        } catch (_) {
          sessionStorage.removeItem(chaveCache);
        }
      }
    }

    estado.carregando = true;
    if (window.ButtonManager && els.btnAtualizar) {
      ButtonManager.setLoading(els.btnAtualizar, true, 'Atualizando...');
    }
    if (window.TableSkeleton) {
      TableSkeleton.render(els.tbody, 6, 8);
    }

    try {
      // Passe o objeto com recurso: 'logs' (padrão do Nexus ERP)
      const resposta = await erpApiGet({ recurso: 'logs', ...filtros });

      if (!resposta || !resposta.success) {
        throw new Error((resposta && resposta.error) || 'Falha ao carregar trilha de auditoria.');
      }

      sessionStorage.setItem(chaveCache, JSON.stringify(resposta));
      renderizarTabela(resposta);
    } catch (erro) {
      els.tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; color: #dc2626; padding: 24px;">
            ⚠️ ${escaparHtml(erro.message)}
          </td>
        </tr>`;
      if (window.Toast) Toast.error(erro.message);
    } finally {
      estado.carregando = false;
      if (window.ButtonManager && els.btnAtualizar) {
        ButtonManager.setLoading(els.btnAtualizar, false);
      }
    }
  }
  function renderizarTabela(resposta) {
    const itens =
      resposta.itens ||
      resposta.logs ||
      resposta.registros ||
      resposta.dados ||
      resposta.lista ||
      (Array.isArray(resposta.data) ? resposta.data : []);

    const pagObj = resposta.paginacao || {};

    const paginaAtual = Number(resposta.pagina || pagObj.pagina || estado.pagina || 1);
    const totalRegistros = Number(resposta.total ?? pagObj.total ?? itens.length);
    const totalPaginas = Number(
      resposta.totalPaginas || resposta.total_paginas || pagObj.total_paginas || Math.max(1, Math.ceil(totalRegistros / ITENS_POR_PAGINA))
    );

    estado.itensAtuais = itens;
    estado.pagina = paginaAtual;
    estado.totalPaginas = totalPaginas;
    estado.totalRegistros = totalRegistros;

    if (els.infoPaginacao) {
      els.infoPaginacao.textContent = `Página ${paginaAtual} de ${totalPaginas} (${totalRegistros} registros)`;
    }
    if (els.btnAnterior) els.btnAnterior.disabled = paginaAtual <= 1;
    if (els.btnProximo) els.btnProximo.disabled = paginaAtual >= totalPaginas;

    if (itens.length === 0) {
      els.tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; color: var(--erp-muted); padding: 24px;">
            Nenhum registro de auditoria encontrado para os filtros aplicados.
          </td>
        </tr>`;
      return;
    }

        els.tbody.innerHTML = itens.map((item, idx) => {
      const dataBruta = item.data_hora || item.criado_em || item.data_registro || item.timestamp || item.data || item.created_at;
      const dataFmt = formatarDataHora(dataBruta);
      const usuario = escaparHtml(item.usuario || item.login || item.usuario_nome || item.autor || 'Sistema');
      const acao = String(item.acao || item.evento || item.operacao || item.tipo || 'INFO').toUpperCase();
      const status = String(item.status || item.situacao || 'ATIVO').toUpperCase();
      const detalhes = escaparHtml(item.detalhes || item.descricao || item.mensagem || item.observacao || item.resumo || '');

      return `
        <tr>
          <td style="white-space: nowrap; color: var(--erp-muted); font-size: 0.82rem;">${dataFmt}</td>
          <td style="font-weight: 600;">${usuario}</td>
          <td>${renderizarBadgeAcao(acao)}</td>
          <td>${renderizarBadgeStatus(status)}</td>
          <td style="max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${detalhes}">
            ${detalhes}
          </td>
          <td style="text-align: right;">
            <button type="button" class="aud-btn btn-inspecionar-log" data-index="${idx}" style="padding: 4px 8px;" title="Inspecionar registro">
              👁️
            </button>
          </td>
        </tr>`;
    }).join('');


    els.tbody.querySelectorAll('.btn-inspecionar-log').forEach((btn) => {
      btn.addEventListener('click', () => {
        const index = Number(btn.getAttribute('data-index'));
        inspecionarLog(estado.itensAtuais[index]);
      });
    });
  }

  function renderizarBadgeAcao(acao) {
    if (acao.includes('EXCLUIR') || acao.includes('EXPURGO') || acao.includes('REVOGAR')) {
      return `<span class="aud-badge aud-badge-err">${escaparHtml(acao)}</span>`;
    }
    if (acao.includes('RESTAURAR') || acao.includes('EDITAR')) {
      return `<span class="aud-badge aud-badge-warn">${escaparHtml(acao)}</span>`;
    }
    if (acao.includes('CRIAR') || acao.includes('LOGIN')) {
      return `<span class="aud-badge aud-badge-info">${escaparHtml(acao)}</span>`;
    }
    return `<span class="aud-badge">${escaparHtml(acao)}</span>`;
  }

  function renderizarBadgeStatus(status) {
    if (status === 'NEGADO' || status === 'ERRO' || status === 'FALHA') {
      return `<span class="aud-badge aud-badge-err">${escaparHtml(status)}</span>`;
    }
    return `<span class="aud-badge aud-badge-ok">${escaparHtml(status)}</span>`;
  }

  function inspecionarLog(item) {
    if (!item || !window.ModalAlert) return;
    const jsonFormatado = escaparHtml(JSON.stringify(item, null, 2));
    ModalAlert.info(
      'Detalhes do Evento de Auditoria',
      `<div style="text-align: left;">
        <p style="font-size: 0.85rem; margin-bottom: 8px;">
          <strong>Operação:</strong> ${escaparHtml(item.acao || '')} | <strong>Usuário:</strong> ${escaparHtml(item.usuario || item.login || 'Sistema')}
        </p>
        <pre style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; font-size: 0.78rem; max-height: 280px; overflow-y: auto; margin: 0;">${jsonFormatado}</pre>
      </div>`
    );
  }

  async function confirmarExpurgoManual() {
    if (!window.ModalAlert) return;

    const confirmado = await ModalAlert.confirm(
      'Confirmar Expurgo da Lixeira',
      'Esta ação removerá <strong>definitivamente</strong> todos os registros na lixeira com mais de <strong>30 dias</strong>. Não será possível restaurá-los depois. Deseja continuar?',
      { confirmText: 'Sim, Expurgar Agora', confirmClass: 'btn-danger' }
    );

    if (!confirmado) return;

    if (window.LoadingOverlay) LoadingOverlay.show('Executando expurgo definitivo da lixeira...');
    try {
            const resp = await erpApiPost({ recurso: 'expurgar_lixeira', dias_retencao: 30 });

      if (!resp || !resp.success) {
        throw new Error((resp && resp.error) || 'Erro ao executar expurgo.');
      }

      if (window.Toast) {
        Toast.success(`Expurgo concluído: ${resp.removidos} registro(s) removido(s).`);
      }
      sessionStorage.removeItem('erp_lixeira_cache');
      limparCachesAuditoria();
      carregarLogs(true);
    } catch (erro) {
      if (window.ModalAlert) ModalAlert.error('Falha no Expurgo', erro.message);
    } finally {
      if (window.LoadingOverlay) LoadingOverlay.hide();
    }
  }

  function formatarDataHora(valor) {
    if (!valor) return '-';
    const dt = new Date(valor);
    if (isNaN(dt.getTime())) return escaparHtml(String(valor));
    return dt.toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  }

  function escaparHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function init() {
    mapearElementos();
    registrarEventos();
    carregarLogs(false);
  }

  return { init, recarregar: () => carregarLogs(true) };
})();
