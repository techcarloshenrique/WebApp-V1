/**
 * NexusExportUtils.js (v1.0)
 * Utilitário central de saída (Exportação CSV/Excel e Impressão Institucional Segura)
 * Padrão Nexus ERP: IIFE + window.NexusExportUtils
 */
(function (window) {
  'use strict';

  /**
   * Escapa valores para o padrão CSV brasileiro (separador ponto e vírgula).
   */
  function _escaparCelulaCSV(valor) {
    if (valor === null || valor === undefined) return '';
    const texto = window.NexusSecurityUtils
      ? window.NexusSecurityUtils.sanitizarCelulaCSV(valor)
      : String(valor).replace(/\r?\n|\r/g, ' ').trim();

    if (texto.includes(';') || texto.includes('"')) {
      return `"${texto.replace(/"/g, '""')}"`;
    }
    return texto;
  }


  /**
   * Filtra e resolve as colunas ativas com base na configuração ou no TableColumnManager.
   */
  function _resolverColunasAtivas(colunas, columnManager) {
    if (columnManager && typeof columnManager.getColunasAtivas === 'function') {
      const ativasIds = columnManager.getColunasAtivas();
      return colunas.filter((col) => ativasIds.includes(col.id || col.campo));
    }
    return colunas.filter((col) => col.visivel !== false);
  }

  /**
   * Gera e baixa um arquivo CSV com BOM UTF-8 (\uFEFF) compatível com Excel PT-BR.
   *
   * @param {Object} opcoes
   * @param {Array<Object>} opcoes.dados - Lista de registros a serem exportados.
   * @param {Array<Object>} opcoes.colunas - Definição das colunas ({ id, titulo, campo, exportValue?, extratorTexto? }).
   * @param {Object} [opcoes.columnManager] - Instância opcional do TableColumnManager para respeitar colunas visíveis.
   * @param {string} [opcoes.nomeArquivo='exportacao'] - Nome base do arquivo (sem extensão).
   * @param {boolean} [opcoes.incluirDataNoNome=true] - Anexa YYYY-MM-DD ao nome do arquivo.
   */
  async function baixarCSV(opcoes) {
    const {
      dados = [],
      colunas = [],
      columnManager = null,
      nomeArquivo = 'exportacao',
      incluirDataNoNome = true,
    } = opcoes || {};

    if (!Array.isArray(dados) || dados.length === 0) {
      if (window.ModalManager?.alerta) {
        await window.ModalManager.alerta({
          titulo: 'Nada para exportar',
          mensagem: 'Não há registros carregados ou filtrados para gerar o arquivo CSV.',
          variante: 'aviso',
        });
      }
      return false;
    }

    const colunasAtivas = _resolverColunasAtivas(colunas, columnManager);

    if (colunasAtivas.length === 0) {
      if (window.ModalManager?.alerta) {
        await window.ModalManager.alerta({
          titulo: 'Nenhuma coluna selecionada',
          mensagem: 'Selecione ao menos uma coluna visível antes de exportar.',
          variante: 'aviso',
        });
      }
      return false;
    }

    // 1. Cabeçalho
    const cabecalho = colunasAtivas
      .map((col) => _escaparCelulaCSV(col.titulo || col.label || col.id))
      .join(';');

    // 2. Linhas de dados (prioriza exportValue -> extratorTexto -> valor bruto do campo)
    const linhas = dados.map((item, idx) => {
      return colunasAtivas
        .map((col) => {
          let valorBruto = '';
          if (typeof col.exportValue === 'function') {
            valorBruto = col.exportValue(item, idx);
          } else if (typeof col.extratorTexto === 'function') {
            valorBruto = col.extratorTexto(item, idx);
          } else {
            const chave = col.campo || col.id;
            valorBruto = item[chave];
          }
          return _escaparCelulaCSV(valorBruto);
        })
        .join(';');
    });

    // 3. Montagem com BOM UTF-8 (\uFEFF) para reconhecimento correto de acentos no Excel
    const conteudoCSV = '\uFEFF' + [cabecalho, ...linhas].join('\r\n');
    const blob = new Blob([conteudoCSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    // 4. Disparo do download
    const sufixoData = incluirDataNoNome
      ? `_${new Date().toISOString().slice(0, 10)}`
      : '';
    const nomeFinal = `${nomeArquivo.replace(/\.csv$/i, '')}${sufixoData}.csv`;

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', nomeFinal);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }

  /**
   * Verifica via requisição HEAD se o template de impressão existe,
   * grava o payload no sessionStorage e abre a visualização em nova aba.
   *
   * @param {Object} opcoes
   * @param {string} opcoes.url - Caminho do template HTML (ex: 'pages/imprimir-alunos.html').
   * @param {string} opcoes.storageKey - Chave no sessionStorage (ex: 'erp_print_alunos').
   * @param {Object} opcoes.payload - Dados, filtros, ordenação e colunas ativas para a página de impressão.
   */
  async function abrirImpressao(opcoesOuUrl, storageKeyArg, payloadArg) {
    // Aceita tanto abrirImpressao(url, storageKey, payload) quanto abrirImpressao({ url, storageKey, payload })
    const opcoes = typeof opcoesOuUrl === 'string'
      ? { url: opcoesOuUrl, storageKey: storageKeyArg, payload: payloadArg }
      : (opcoesOuUrl || {});

    const { url, storageKey, payload } = opcoes;

    if (!url || !storageKey) {
      console.error('[NexusExportUtils] Parâmetros "url" e "storageKey" são obrigatórios.');
      return false;
    }


    try {
      // Verificação prévia de existência do arquivo HTML via HEAD
      const resposta = await fetch(url, {
        method: 'HEAD',
        cache: 'no-cache',
      });

      if (!resposta.ok) {
        if (window.ModalManager?.alerta) {
          await window.ModalManager.alerta({
            titulo: 'Modelo de impressão indisponível',
            mensagem: `O arquivo de impressão (${url}) não foi encontrado no servidor (Erro ${resposta.status}).`,
            variante: 'perigo',
          });
        }
        return false;
      }

      // Grava o payload sincronizado (dados + filtros + colunas ativas)
      sessionStorage.setItem(storageKey, JSON.stringify(payload || {}));

      // Abre em nova aba
      const novaAba = window.open(url, '_blank');
      if (!novaAba && window.ModalManager?.alerta) {
        await window.ModalManager.alerta({
          titulo: 'Pop-up bloqueado',
          mensagem: 'Permita a abertura de pop-ups no navegador para visualizar a página de impressão.',
          variante: 'aviso',
        });
        return false;
      }

      return true;
    } catch (erro) {
      console.error('[NexusExportUtils] Falha ao validar template de impressão:', erro);
      if (window.ModalManager?.alerta) {
        await window.ModalManager.alerta({
          titulo: 'Erro de comunicação',
          mensagem: 'Não foi possível verificar o modelo de impressão. Verifique sua conexão e tente novamente.',
          variante: 'perigo',
        });
      }
      return false;
    }
  }

  // Exposição no escopo global seguindo o padrão do Nexus ERP
  window.NexusExportUtils = {
    baixarCSV,
    abrirImpressao,
  };
})(window);
