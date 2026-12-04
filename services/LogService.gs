const LogsService = {
  listar2() {
    return lerTabelaGenerica(CONFIG.ABAS.LOGS);
  },

  /**
   * Lista logs de auditoria com paginação e filtros (mais recentes primeiro)
   */
  /**
   * Lista logs de auditoria com paginação e filtros (mais recentes primeiro)
   */
  listar: function(params) {
    params = params || {};
    const pagina = Math.max(1, parseInt(params.pagina, 10) || 1);
    const limite = Math.min(100, Math.max(5, parseInt(params.itensPorPagina || params.limite, 10) || 20));
    const filtroStatus = String(params.status || '').trim().toUpperCase();
    const filtroAcao = String(params.acao || '').trim().toUpperCase();
    const busca = String(params.busca || '').trim().toLowerCase();
    const filtroData = String(params.data || '').trim(); // yyyy-MM-dd

    const registros = lerTabelaGenerica(CONFIG.ABAS.LOGS) || [];

    // Ordena do mais recente para o mais antigo (sem mutar o array original)
    const filtrados = registros.slice().reverse().filter(item => {
      const dataStr = String(item.data_hora || item.datahora || item.data || item.timestamp || '');
      const usuarioItem = String(item.usuario || item.login || '').toLowerCase();
      const acaoItem = String(item.acao || '').toUpperCase();
      const statusItem = String(item.status || '').toUpperCase();
      const detalhesItem = String(item.detalhes || item.descricao || '').toLowerCase();

      if (filtroStatus && statusItem !== filtroStatus) return false;
      if (filtroAcao && acaoItem !== filtroAcao) return false;

      if (filtroData) {
        // Compara yyyy-MM-dd no início da string ou converte Date
        if (dataStr.indexOf(filtroData) !== 0) {
          const dt = new Date(dataStr);
          if (isNaN(dt.getTime())) return false;
          const isoLocal = Utilities.formatDate(dt, CONFIG.TIMEZONE, 'yyyy-MM-dd');
          if (isoLocal !== filtroData) return false;
        }
      }

      if (busca) {
        const textoCompleto = `${usuarioItem} ${acaoItem.toLowerCase()} ${statusItem.toLowerCase()} ${detalhesItem}`;
        if (!textoCompleto.includes(busca)) return false;
      }

      return true;
    });

    const total = filtrados.length;
    const totalPaginas = Math.max(1, Math.ceil(total / limite));
    const paginaSegura = Math.min(pagina, totalPaginas);
    const inicio = (paginaSegura - 1) * limite;
    const itens = filtrados.slice(inicio, inicio + limite);

        // No final de LogsService.listar:
    return {
      itens: itens,
      data: itens, // Mantém compatibilidade com qualquer tela que leia res.data
      pagina: paginaSegura,
      total: total,
      totalPaginas: totalPaginas,
      paginacao: {
        pagina: paginaSegura,
        limite: limite,
        total: total,
        total_paginas: totalPaginas
      }
    };

  },

  limpar(usuario = 'admin', token = '') {
    const sheet = getSheet(CONFIG.ABAS.LOGS);
    const ultimaLinha = sheet.getLastRow();
    if (ultimaLinha > 1) {
      sheet.deleteRows(2, ultimaLinha - 1);
    }
    this.registrar(usuario, 'LIMPAR_LOGS', 'SUCESSO', 'Histórico de auditoria limpo manualmente pelo administrador.', token);
    return { message: 'Registros de auditoria limpos com sucesso.' };
  },


  registrar(usuario, acao, status, detalhes = '', token = '') {
    try {
      const sheet = getSheet(CONFIG.ABAS.LOGS);

      const dataHora = Utilities.formatDate(
        new Date(),
        CONFIG.TIMEZONE,
        'yyyy-MM-dd HH:mm:ss'
      );

      sheet.appendRow([
        dataHora,
        usuario || 'anonimo',
        acao || 'DESCONHECIDA',
        status || 'INFO',
        detalhes,
        token || '-'
      ]);

      return true;
    } catch (err) {
      return false;
    }
  }
};

// Função global exposta para o google.script.run do logs.html
function apiListarLogsPaginados(params) {
  return LogsService.listar(params);
}
