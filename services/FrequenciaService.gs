const FrequenciaService = (() => {


  function obterAba_() {
    const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
    const nomeAba = (CONFIG.ABAS && CONFIG.ABAS.FREQUENCIA) ? CONFIG.ABAS.FREQUENCIA : 'frequencia';
    let sheet = ss.getSheetByName(nomeAba);

    if (!sheet) {
      sheet = ss.insertSheet(nomeAba);
      sheet.getRange(1, 1, 1, CABECALHO.length).setValues([CABECALHO]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    return sheet;
  }

  function normalizarDataISO_(valor) {
    if (!valor) return '';
    if (valor instanceof Date && !isNaN(valor.getTime())) {
      return Utilities.formatDate(valor, CONFIG.TIMEZONE, 'yyyy-MM-dd');
    }
    const str = String(valor).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    const partes = str.split('/');
    if (partes.length === 3) return `${partes[2]}-${partes[1].padStart(2, '0')}-${partes[0].padStart(2, '0')}`;
    return str;
  }

  function listar(params = {}) {
    obterAba_();
    const nomeAba = CONFIG.ABAS.FREQUENCIAS || 'frequencias';
    const registros = lerTabelaGenerica(nomeAba) || [];

    const dataFiltro = normalizarDataISO_(params.data);
    const matriculaFiltro = String(params.matricula || '').trim().toLowerCase();
    const serieFiltro = String(params.serie || '').trim().toLowerCase();
    const turmaFiltro = String(params.turma || '').trim().toLowerCase();
    const turnoFiltro = String(params.turno || '').trim().toLowerCase();
    const statusFiltro = String(params.status || '').trim().toUpperCase();
    const busca = String(params.busca || '').trim().toLowerCase();

    const filtrados = registros.map(r => ({
      ...r,
      data: normalizarDataISO_(r.data)
    })).filter(r => {
      if (dataFiltro && r.data !== dataFiltro) return false;
      if (matriculaFiltro && String(r.matricula || '').trim().toLowerCase() !== matriculaFiltro) return false;
      if (serieFiltro && String(r.serie || '').trim().toLowerCase() !== serieFiltro) return false;
      if (turmaFiltro && String(r.turma || '').trim().toLowerCase() !== turmaFiltro) return false;
      if (turnoFiltro && String(r.turno || '').trim().toLowerCase() !== turnoFiltro) return false;
      if (statusFiltro && String(r.status || '').trim().toUpperCase() !== statusFiltro) return false;

      if (busca) {
        const alvo = `${r.aluno_nome || ''} ${r.matricula || ''} ${r.turma || ''} ${r.disciplina || ''}`.toLowerCase();
        if (!alvo.includes(busca)) return false;
      }
      return true;
    });

    // Mais recentes primeiro
    filtrados.reverse();

    const pagina = Math.max(1, parseInt(params.pagina, 10) || 1);
    const limite = Math.min(200, Math.max(5, parseInt(params.itensPorPagina || params.limite, 10) || 50));
    const total = filtrados.length;
    const totalPaginas = Math.max(1, Math.ceil(total / limite));
    const paginaSegura = Math.min(pagina, totalPaginas);
    const inicio = (paginaSegura - 1) * limite;
    const itens = filtrados.slice(inicio, inicio + limite);

    return {
      itens,
      data: itens,
      pagina: paginaSegura,
      total,
      totalPaginas
    };
  }

  /**
   * Salva chamada em lote (upsert por data + matricula + disciplina)
   */
  function salvarLote(payload, usuarioLogin = 'sistema', tokenRecebido = '') {
    const itens = Array.isArray(payload.registros) ? payload.registros : (Array.isArray(payload.itens) ? payload.itens : []);
    if (!itens.length) {
      throw new Error('Nenhum registro de frequência enviado para salvamento.');
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);

    try {
      const sheet = obterAba_();
      const agora = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
      const dataPadrao = normalizarDataISO_(payload.data) || Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
      const disciplinaPadrao = String(payload.disciplina || 'Geral').trim();

      const dadosAtuais = sheet.getDataRange().getValues();
      const mapaExistentes = new Map();

      // Indexa linhas existentes por "data|matricula|disciplina" para evitar duplicidade
      for (let i = 1; i < dadosAtuais.length; i++) {
        const row = dadosAtuais[i];
        const chave = `${normalizarDataISO_(row[1])}|${String(row[2]).trim().toLowerCase()}|${String(row[7] || 'Geral').trim().toLowerCase()}`;
        mapaExistentes.set(chave, i + 1); // Número real da linha na planilha
      }

      const novasLinhas = [];
      let atualizados = 0;

      itens.forEach((item, idx) => {
        const matricula = String(item.matricula || '').trim();
        if (!matricula) return;

        const dataReg = normalizarDataISO_(item.data) || dataPadrao;
        const disciplina = String(item.disciplina || disciplinaPadrao).trim();
        const status = String(item.status || 'PRESENTE').trim().toUpperCase();
        const justificativa = String(item.justificativa || '').trim();
        const chave = `${dataReg}|${matricula.toLowerCase()}|${disciplina.toLowerCase()}`;

        const linhaExistente = mapaExistentes.get(chave);

        if (linhaExistente) {
          // Atualiza status, justificativa e carimbo de edição na linha existente
          sheet.getRange(linhaExistente, 9, 1, 2).setValues([[status, justificativa]]);
          sheet.getRange(linhaExistente, 13).setValue(agora);
          atualizados++;
        } else {
          const id = `FREQ_${Date.now()}_${idx}`;
          novasLinhas.push([
            id,
            dataReg,
            matricula,
            String(item.aluno_nome || item.nome || '').trim(),
            String(item.serie || payload.serie || '').trim(),
            String(item.turma || payload.turma || '').trim(),
            String(item.turno || payload.turno || '').trim(),
            disciplina,
            status,
            justificativa,
            String(usuarioLogin),
            agora,
            agora
          ]);
        }
      });

      if (novasLinhas.length > 0) {
        const ultimaLinha = sheet.getLastRow();
        sheet.getRange(ultimaLinha + 1, 1, novasLinhas.length, CABECALHO.length).setValues(novasLinhas);
      }

      if (typeof LogsService !== 'undefined') {
        LogsService.registrar(
          usuarioLogin,
          'REGISTRAR_FREQUENCIA',
          'SUCESSO',
          `Chamada salva (${novasLinhas.length} novo(s), ${atualizados} atualizado(s)) | Data: ${dataPadrao}`,
          tokenRecebido
        );
      }

      return {
        message: `Frequência salva com sucesso (${novasLinhas.length} inserido(s), ${atualizados} atualizado(s)).`,
        inseridos: novasLinhas.length,
        atualizados
      };
    } finally {
      lock.releaseLock();
    }
  }

  /**
   * Calcula indicadores de frequência de um aluno específico (Portal do Responsável / Ficha)
   */
  function resumoPorMatricula(matricula) {
    const matLimpa = String(matricula || '').trim().toLowerCase();
    if (!matLimpa) return { disponivel: false };

    const { itens } = listar({ matricula: matLimpa, limite: 200 });
    let presencas = 0;
    let faltas = 0;
    let justificadas = 0;
    let atrasos = 0;

    itens.forEach(reg => {
      const st = String(reg.status || '').toUpperCase();
      if (st === 'PRESENTE') presencas++;
      else if (st === 'FALTA') faltas++;
      else if (st === 'FALTA_JUSTIFICADA') justificadas++;
      else if (st === 'ATRASO') atrasos++;
    });

    const totalAulas = presencas + faltas + justificadas + atrasos;
    const presencasValidas = presencas + atrasos + justificadas;
    const percentual = totalAulas > 0 ? Number(((presencasValidas / totalAulas) * 100).toFixed(1)) : 100;

    return {
      disponivel: true,
      total_registros: totalAulas,
      presencas,
      faltas,
      justificadas,
      atrasos,
      percentual_frequencia: percentual,
      historico_recente: itens.slice(0, 15).map(r => ({
        data: r.data,
        disciplina: r.disciplina || 'Geral',
        status: r.status,
        justificativa: r.justificativa || ''
      }))
    };
  }

  /**
   * Identifica alunos com excesso de faltas não justificadas para Busca Ativa
   */
  function obterAlertasBuscaAtiva(minFaltas = 3) {
    obterAba_();
    const registros = lerTabelaGenerica(CONFIG.ABAS.FREQUENCIAS || 'frequencias') || [];
    const contagem = {};

    registros.forEach(r => {
      if (String(r.status || '').toUpperCase() === 'FALTA') {
        const mat = String(r.matricula || '').trim();
        if (!mat) return;
        if (!contagem[mat]) {
          contagem[mat] = {
            matricula: mat,
            aluno_nome: r.aluno_nome || 'Não informado',
            serie: r.serie || '-',
            turma: r.turma || '-',
            turno: r.turno || '-',
            total_faltas: 0,
            ultima_falta: ''
          };
        }
        contagem[mat].total_faltas++;
        const dt = normalizarDataISO_(r.data);
        if (dt > contagem[mat].ultima_falta) contagem[mat].ultima_falta = dt;
      }
    });

    const alertas = Object.values(contagem)
      .filter(item => item.total_faltas >= minFaltas)
      .sort((a, b) => b.total_faltas - a.total_faltas);

    return {
      itens: alertas,
      data: alertas,
      total: alertas.length
    };
  }

  return {
    listar,
    salvarLote,
    resumoPorMatricula,
    obterAlertasBuscaAtiva
  };
})();
