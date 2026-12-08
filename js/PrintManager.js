/**
 * Nexus ERP - PrintManager v1.2
 * Gerenciador central de modelos de impressão, integração dinâmica com ToolbarManager,
 * autorização por PIN, configuração de folha (@page A4/A5 + retrato/paisagem) e auditoria.
 */
window.PrintManager = window.PrintManager || (() => {
  const CACHE_KEY = 'erp_cache_config_impressoes_v1';
  const CACHE_TTL_MS = 10 * 60 * 1000;
  let promessaCarregamento = null;

  const MAPA_STORAGE_PADRAO = {
    alunos: 'erp_impressao_lista_alunos_payload',
    ocorrencias: 'erp_impressao_lista_ocorrencias_payload'
  };

  function lerCache() {
    try {
      const bruto = sessionStorage.getItem(CACHE_KEY);
      if (!bruto) return null;
      const parsed = JSON.parse(bruto);
      if (!parsed || !Array.isArray(parsed.dados)) return null;
      if (Date.now() - parsed.timestamp > CACHE_TTL_MS) return null;
      return parsed.dados;
    } catch (_) {
      return null;
    }
  }

  function salvarCache(dados) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({
        timestamp: Date.now(),
        dados: Array.isArray(dados) ? dados : []
      }));
    } catch (_) {}
  }

  function limparCache() {
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch (_) {}
  }

  const navEntry = performance.getEntriesByType?.('navigation')?.[0];
  if (navEntry && navEntry.type === 'reload') {
    limparCache();
  }

  function normalizarBooleano(valor, fallback = true) {
    if (typeof valor === 'boolean') return valor;
    const str = String(valor ?? '').trim().toLowerCase();
    if (!str) return fallback;
    return ['true', '1', 'sim', 's', 'ativo', 'yes'].includes(str);
  }

  async function carregarConfiguracoes(forcarAtualizacao = false) {
    if (!forcarAtualizacao) {
      const emCache = lerCache();
      if (emCache) return emCache;
    }

    if (promessaCarregamento && !forcarAtualizacao) {
      return promessaCarregamento;
    }

    promessaCarregamento = (async () => {
      try {
        if (typeof window.erpApiGet !== 'function') return [];
        const resp = await window.erpApiGet({ recurso: 'config_impressoes' });
        const lista = Array.isArray(resp?.data)
          ? resp.data
          : (Array.isArray(resp?.dados) ? resp.dados : (Array.isArray(resp) ? resp : []));

        const normalizados = lista.map((item) => {
          const cab = String(item.cabecalho || '').trim();
          const rod = String(item.rodape || '').trim();
          return {
            id: String(item.id || '').trim(),
            chave: String(item.chave || '').trim(),
            rotulo: String(item.rotulo || item.titulo || item.chave || 'Imprimir').trim(),
            arquivo: String(item.arquivo || '').trim(),
            tela: String(item.tela || '').trim().toLowerCase().replace(/^#/, ''),
            storage_key: String(item.storage_key || '').trim(),
            tipo_papel: String(item.tipo_papel || 'A4').trim().toUpperCase(),
            orientacao: String(item.orientacao || 'retrato').trim().toLowerCase(),
            cabecalho: cab,
            repete_cabecalho: cab ? normalizarBooleano(item.repete_cabecalho, false) : false,
            rodape: rod,
            ordem: Number(item.ordem || 99),
            exige_selecao: normalizarBooleano(item.exige_selecao, false),
            exige_pin: normalizarBooleano(item.exige_pin, false),
            ativo: normalizarBooleano(item.ativo, true)
          };
        });

        salvarCache(normalizados);
        return normalizados;
      } catch (err) {
        console.warn('[PrintManager] Falha ao carregar config_impressoes:', err);
        return lerCache() || [];
      } finally {
        promessaCarregamento = null;
      }
    })();

    return promessaCarregamento;
  }

  async function obterPorTela(tela, apenasAtivos = true) {
    const telaNorm = String(tela || '').replace(/^#/, '').trim().toLowerCase();
    if (!telaNorm) return [];

    const todos = await carregarConfiguracoes(false);
    return todos
      .filter((m) => m.tela === telaNorm && (!apenasAtivos || m.ativo))
      .sort((a, b) => a.ordem - b.ordem);
  }

  async function obterPorChave(chave) {
    const chaveNorm = String(chave || '').trim();
    if (!chaveNorm) return null;
    const todos = await carregarConfiguracoes(false);
    return todos.find((m) => m.chave === chaveNorm) || null;
  }

  async function verificarPinSeNecessario(cfg) {
    if (!cfg?.exige_pin) return { autorizado: true, autorizador: null };

    if (!window.PinAuthManager && window.ScriptLoader) {
      await window.ScriptLoader.carregar('../js/PinAuthManager.js', { versao: '1' }).catch(() => {});
    }
    if (!window.PinAuthManager) {
      alert('Módulo de validação de PIN (PinAuthManager.js) não encontrado.');
      return { autorizado: false, autorizador: null };
    }

    const auth = await window.PinAuthManager.solicitarAutorizacao({
      titulo: `Autorização: ${cfg.rotulo || 'Impressão'}`,
      mensagem: 'Este modelo de impressão exige PIN de autorização. Informe seu PIN (4 a 6 dígitos):',
      contexto: `${cfg.tela || ''} - ${cfg.rotulo || cfg.chave || ''}`
    });

    if (!auth || !auth.autorizado) {
      return { autorizado: false, autorizador: null };
    }
    return { autorizado: true, autorizador: auth.autorizador || null };
  }

  function registrarAuditoriaAssincrona(modelo, meta = {}) {
    try {
      if (typeof window.erpApiPost !== 'function') return;
      if (window.NetworkStatusManager && !navigator.onLine) return;

      window.erpApiPost({
        acao: 'registrar_log_impressao',
        dados: {
          modelo_id: modelo.id || '',
          chave: modelo.chave || '',
          rotulo: modelo.rotulo || '',
          tela: modelo.tela || '',
          tipo_papel: modelo.tipo_papel || 'A4',
          orientacao: modelo.orientacao || 'retrato',
          quantidade_registros: Number(meta.quantidadeRegistros || 0),
          autorizado_por: String(meta.autorizadoPor || '')
        }
      }).catch(() => {});
    } catch (_) {}
  }
  async function imprimir({
    chave,
    modelo = null,
    payload = {},
    urlFallback = '',
    storageKeyFallback = '',
    registrarLog = true,
    quantidadeRegistros = 0,
    pinValidado = false,
    autorizadorPin = null
  } = {}) {
    const cfg = modelo || (chave ? await obterPorChave(chave) : null);

    if (cfg && !cfg.ativo) {
      alert(`O modelo de impressão "${cfg.rotulo}" está desativado no momento.`);
      return false;
    }

    let autorizadorFinal = autorizadorPin;
    if (!pinValidado) {
      const checkPin = await verificarPinSeNecessario(cfg);
      if (!checkPin.autorizado) return false;
      autorizadorFinal = checkPin.autorizador;
    }

    const urlFinal = cfg?.arquivo || urlFallback;
    const storageKeyFinal =
      cfg?.storage_key ||
      storageKeyFallback ||
      MAPA_STORAGE_PADRAO[cfg?.tela] ||
      `erp_print_${(cfg?.chave || chave || 'doc').toLowerCase()}`;

    if (!urlFinal) {
      alert('Nenhum arquivo de template configurado para esta impressão.');
      return false;
    }

    const textoAutorizador = autorizadorFinal
      ? `${autorizadorFinal.nome || ''} (${autorizadorFinal.login || ''})`.trim()
      : '';

    // Em imprimir() -> const configPagina = { ... }:
    const cabecalhoFinal = String(cfg?.cabecalho || '').trim();
    const rodapeFinal = String(cfg?.rodape || '').trim();

    const configPagina = {
      tipo_papel: cfg?.tipo_papel || 'A4',
      orientacao: cfg?.orientacao || 'retrato',
      cabecalho: cabecalhoFinal,
      repete_cabecalho: cabecalhoFinal ? Boolean(cfg?.repete_cabecalho) : false,
      rodape: rodapeFinal
    };


    const payloadEnriquecido = {
      ...payload,
      _metaImpressao: {
        id: cfg?.id || '',
        chave: cfg?.chave || chave || '',
        rotulo: cfg?.rotulo || '',
        emitidoEm: new Date().toISOString(),
        emitidoPor: window.USUARIO_ATUAL?.nome || window.USUARIO_ATUAL?.email || 'Usuário',
        autorizadoPor: textoAutorizador
      },
      configPagina
    };

    try {
      const json = JSON.stringify(payloadEnriquecido);
      sessionStorage.setItem(storageKeyFinal, json);
      localStorage.setItem(storageKeyFinal, json);
    } catch (_) {}

    if (window.NexusExportUtils?.abrirImpressao) {
      await window.NexusExportUtils.abrirImpressao({
        url: urlFinal,
        storageKey: storageKeyFinal,
        payload: payloadEnriquecido
      });
    } else {
      window.open(urlFinal, '_blank', 'noopener');
    }

    if (registrarLog && cfg) {
      registrarAuditoriaAssincrona(cfg, {
        quantidadeRegistros,
        autorizadoPor: textoAutorizador
      });
    }

    return true;
  }

  async function vincularToolbar({
    tela,
    toolbar,
    obterPayload,
    antesDe = 'exportar',
    fallbacks = []
  } = {}) {
    if (!toolbar || typeof toolbar.adicionarOuAtualizarAcao !== 'function') return;

    let modelos = await obterPorTela(tela, true);

    if (!modelos.length && Array.isArray(fallbacks) && fallbacks.length) {
      modelos = fallbacks.map((fb, idx) => ({
        id: fb.id || `LOCAL-${idx + 1}`,
        chave: fb.chave,
        rotulo: fb.rotulo || 'Imprimir',
        arquivo: fb.arquivo,
        tela,
        storage_key: fb.storage_key || MAPA_STORAGE_PADRAO[tela] || '',
        tipo_papel: fb.tipo_papel || 'A4',
        orientacao: fb.orientacao || 'retrato',
        ordem: fb.ordem ?? idx + 1,
        exige_selecao: Boolean(fb.exige_selecao),
        exige_pin: Boolean(fb.exige_pin),
        ativo: true
      }));
    }

    if (!modelos.length) {
      toolbar.removerAcao('imprimir');
      return;
    }

    const dispararImpressaoModelo = async (modelo) => {
      if (!modelo.ativo) {
        alert(`O modelo de impressão "${modelo.rotulo}" está desativado no momento.`);
        return;
      }

      const checkPin = await verificarPinSeNecessario(modelo);
      if (!checkPin.autorizado) return;

      if (typeof obterPayload !== 'function') {
        await imprimir({
          modelo,
          pinValidado: true,
          autorizadorPin: checkPin.autorizador
        });
        return;
      }

      const resultado = await obterPayload(modelo.chave, modelo);
      if (resultado === null || resultado === false) return;

      const qtd = Array.isArray(resultado?.registros)
        ? resultado.registros.length
        : (Array.isArray(resultado?.alunos) ? resultado.alunos.length : (Array.isArray(resultado?.ocorrencias) ? resultado.ocorrencias.length : 0));

      await imprimir({
        modelo,
        payload: resultado,
        quantidadeRegistros: qtd,
        pinValidado: true,
        autorizadorPin: checkPin.autorizador
      });
    };

    if (modelos.length === 1) {
      const unico = modelos[0];
      toolbar.adicionarOuAtualizarAcao({
        id: 'imprimir',
        label: unico.rotulo || 'Imprimir',
        variante: 'ghost',
        onClick: () => dispararImpressaoModelo(unico)
      }, { antesDe });
      return;
    }

    toolbar.adicionarOuAtualizarAcao({
      id: 'imprimir',
      label: 'Imprimir',
      variante: 'ghost',
      opcoes: modelos.map((m) => ({
        label: m.rotulo,
        sublabel: `${m.tipo_papel} • ${m.orientacao === 'paisagem' ? 'Paisagem' : 'Retrato'}${m.exige_pin ? ' • Exige PIN' : ''}`,
        valor: m.chave,
        onClick: () => dispararImpressaoModelo(m)
      }))
    }, { antesDe });
  }

  function lerPayloadAtual(storageKey = '') {
    const chaves = [
      storageKey,
      'erp_impressao_lista_alunos_payload',
      'erp_impressao_lista_ocorrencias_payload'
    ].filter(Boolean);

    for (const key of chaves) {
      try {
        const raw = sessionStorage.getItem(key) || localStorage.getItem(key);
        if (raw) return JSON.parse(raw);
      } catch (_) {}
    }
    return {};
  }

  function aplicarConfiguracaoPagina(configPagina = {}, payload = null) {
    const papelRaw = String(configPagina?.tipo_papel || 'A4').trim().toUpperCase();
    const orientacaoRaw = String(configPagina?.orientacao || 'retrato').trim().toLowerCase();

    const isPaisagem = orientacaoRaw === 'paisagem' || orientacaoRaw === 'landscape';
    const cssSize = papelRaw === 'A5' ? 'A5' : (papelRaw === 'CARTA' ? 'letter' : 'A4');
    const cssOrient = isPaisagem ? 'landscape' : 'portrait';

    const dimensoes = {
      A4:     isPaisagem ? { w: '297mm', h: '210mm' } : { w: '210mm', h: '297mm' },
      A5:     isPaisagem ? { w: '210mm', h: '148mm' } : { w: '148mm', h: '210mm' },
      letter: isPaisagem ? { w: '279mm', h: '216mm' } : { w: '216mm', h: '279mm' }
    };
    const dim = dimensoes[cssSize] || dimensoes.A4;

    let styleEl = document.getElementById('nexus-print-page-setup');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'nexus-print-page-setup';
      document.head.appendChild(styleEl);
    }

    styleEl.textContent = `
      @page {
        size: ${cssSize} ${cssOrient} !important;
        margin: ${cssSize === 'A5' ? '8mm' : '12mm'};
      }
      @media screen {
        .folha-a4, .print-page, .sheet, main.relatorio-container {
          max-width: ${dim.w} !important;
          min-height: ${dim.h} !important;
        }
      }
      @media print {
        html, body { width: ${dim.w}; }
        .folha-a4, .print-page, .sheet, main.relatorio-container {
          max-width: 100% !important;
          width: 100% !important;
        }
        table.nexus-print-repeat-shell > thead { display: table-header-group; }
      }
    `;

    if (document.body) {
      document.body.classList.remove('papel-a4', 'papel-a5', 'papel-letter', 'orientacao-retrato', 'orientacao-paisagem');
      document.body.classList.add(`papel-${cssSize.toLowerCase()}`, `orientacao-${isPaisagem ? 'paisagem' : 'retrato'}`);
    }

    const temCabecalhoOuRodape = Boolean(String(configPagina?.cabecalho || '').trim() || String(configPagina?.rodape || '').trim());
    if (!temCabecalhoOuRodape) return;

    const dadosPayload = payload || lerPayloadAtual();
    const executarRender = () => window.PrintLayoutRenderer?.renderizar?.(configPagina, dadosPayload);

    if (window.PrintLayoutRenderer) {
      executarRender();
    } else {
      const script = document.createElement('script');
      script.src = '../../js/PrintLayoutRenderer.js';
      script.onload = executarRender;
      script.onerror = () => {
        const fallback = document.createElement('script');
        fallback.src = '../js/PrintLayoutRenderer.js';
        fallback.onload = executarRender;
        document.head.appendChild(fallback);
      };
      document.head.appendChild(script);
    }
  }


  return {
    carregarConfiguracoes,
    obterPorTela,
    obterPorChave,
    imprimir,
    vincularToolbar,
    aplicarConfiguracaoPagina,
    limparCache
  };
})();
