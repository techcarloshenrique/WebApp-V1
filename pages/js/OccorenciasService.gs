const OcorrenciasService = (() => {
  const ABA = 'Ocorrencias';
  const CABECALHO_PADRAO = [
    'id', 'data_ocorrencia', 'matricula', 'aluno_nome', 'envolvidos',
    'serie', 'turma', 'turno', 'tipo', 'gravidade',
    'descricao', 'responsavel_notificado', 'status', 'registrado_por'
  ];

  function obterAba() {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(ABA);
    if (!sheet) {
      sheet = ss.insertSheet(ABA);
      sheet.appendRow(CABECALHO_PADRAO);
      sheet.getRange(1, 1, 1, CABECALHO_PADRAO.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    return sheet;
  }

  function obterEstruturaCabecalho(sheet) {
    const ultimaColuna = sheet.getLastColumn();
    if (ultimaColuna === 0) {
      sheet.appendRow(CABECALHO_PADRAO);
      sheet.getRange(1, 1, 1, CABECALHO_PADRAO.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
      .map(h => String(h).trim());

    const mapa = {};
    headers.forEach((nome, index) => {
      if (nome) mapa[nome] = index;
    });

    return { headers, mapa };
  }

  function montarLinhaPorCabecalho(headers, dadosObjeto, linhaExistente = []) {
    return headers.map((colNome, index) => {
      if (Object.prototype.hasOwnProperty.call(dadosObjeto, colNome)) {
        return dadosObjeto[colNome];
      }
      return linhaExistente[index] !== undefined ? linhaExistente[index] : '';
    });
  }

  function listar(params = {}) {
    const sheet = obterAba();
    const dados = sheet.getDataRange().getValues();
    if (dados.length <= 1) {
      return { data: [], total: 0, paginaAtual: 1, totalPaginas: 1 };
    }

    const headers = dados[0].map(h => String(h).trim());
    const busca = String(params.busca || '').toLowerCase().trim();
    const turno = String(params.turno || '').toLowerCase().trim();
    const tipo = String(params.tipo || '').toLowerCase().trim();
    const gravidade = String(params.gravidade || '').toLowerCase().trim();
    const status = String(params.status || '').toLowerCase().trim();

    let registros = dados.slice(1).map(row => {
      const obj = {};
      headers.forEach((col, i) => {
        if (!col) return;
        let val = row[i];
        if (val instanceof Date) {
          val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
        }
        obj[col] = val !== undefined && val !== null ? String(val) : '';
      });
      return obj;
    }).filter(item => item.id);

    registros.sort((a, b) => String(b.data_ocorrencia || '').localeCompare(String(a.data_ocorrencia || '')));

    if (busca) {
      registros = registros.filter(o =>
        (o.aluno_nome || '').toLowerCase().includes(busca) ||
        (o.envolvidos || '').toLowerCase().includes(busca) ||
        (o.matricula || '').toLowerCase().includes(busca) ||
        (o.serie || '').toLowerCase().includes(busca) ||
        (o.descricao || '').toLowerCase().includes(busca)
      );
    }
    if (turno) registros = registros.filter(o => (o.turno || '').toLowerCase() === turno);
    if (tipo) registros = registros.filter(o => (o.tipo || '').toLowerCase() === tipo);
    if (gravidade) registros = registros.filter(o => (o.gravidade || '').toLowerCase() === gravidade);
    if (status) registros = registros.filter(o => (o.status || '').toLowerCase() === status);

    const total = registros.length;
    const itensPorPagina = Math.max(1, Number(params.itensPorPagina || 10));
    const totalPaginas = Math.max(1, Math.ceil(total / itensPorPagina));
    const paginaAtual = Math.min(Math.max(1, Number(params.pagina || 1)), totalPaginas);
    const inicio = (paginaAtual - 1) * itensPorPagina;

    return {
      data: registros.slice(inicio, inicio + itensPorPagina),
      total,
      paginaAtual,
      totalPaginas
    };
  }

  function criar(payload, usuarioLogin, tokenRecebido) {
    if (!payload.aluno_nome || !payload.data_ocorrencia || !payload.descricao) {
      throw new Error('Preencha o aluno principal, a data e o relato da ocorrência.');
    }

    const sheet = obterAba();
    const { headers } = obterEstruturaCabecalho(sheet);
    const novoId = 'OC-' + new Date().getTime();

    const registroObjeto = {
      id: novoId,
      data_ocorrencia: String(payload.data_ocorrencia || ''),
      matricula: String(payload.matricula || '').trim(),
      aluno_nome: String(payload.aluno_nome || '').trim(),
      envolvidos: String(payload.envolvidos || '').trim(),
      serie: String(payload.serie || '').trim(),
      turma: String(payload.turma || '').trim(),
      turno: String(payload.turno || '').trim(),
      tipo: String(payload.tipo || 'Disciplinar'),
      gravidade: String(payload.gravidade || 'Leve'),
      descricao: String(payload.descricao || '').trim(),
      responsavel_notificado: String(payload.responsavel_notificado || 'Não'),
      status: String(payload.status || 'aberta'),
      registrado_por: String(usuarioLogin || payload.registrado_por || 'sistema')
    };

    const novaLinha = montarLinhaPorCabecalho(headers, registroObjeto);
    sheet.appendRow(novaLinha);

    LogsService.registrar(usuarioLogin, 'CRIAR_OCORRENCIA', 'SUCESSO', `Ocorrência ${novoId} (${payload.aluno_nome})`, tokenRecebido);
    return { message: 'Ocorrência registrada com sucesso!', id: novoId };
  }

  function editar(payload, usuarioLogin, tokenRecebido) {
    if (!payload.id) throw new Error('ID da ocorrência não informado.');

    const sheet = obterAba();
    const { headers, mapa } = obterEstruturaCabecalho(sheet);

    if (mapa.id === undefined) {
      throw new Error('A coluna "id" não foi encontrada no cabeçalho da planilha.');
    }

    const dados = sheet.getDataRange().getValues();
    const idBusca = String(payload.id).trim();
    const colIdIndex = mapa.id;

    for (let i = 1; i < dados.length; i++) {
      if (String(dados[i][colIdIndex]).trim() === idBusca) {
        const linhaAtual = dados[i];

        const registroAtualizado = {
          id: idBusca,
          data_ocorrencia: String(payload.data_ocorrencia || ''),
          matricula: String(payload.matricula || '').trim(),
          aluno_nome: String(payload.aluno_nome || '').trim(),
          envolvidos: String(payload.envolvidos || '').trim(),
          serie: String(payload.serie || '').trim(),
          turma: String(payload.turma || '').trim(),
          turno: String(payload.turno || '').trim(),
          tipo: String(payload.tipo || 'Disciplinar'),
          gravidade: String(payload.gravidade || 'Leve'),
          descricao: String(payload.descricao || '').trim(),
          responsavel_notificado: String(payload.responsavel_notificado || 'Não'),
          status: String(payload.status || 'aberta')
        };

        const valoresLinha = montarLinhaPorCabecalho(headers, registroAtualizado, linhaAtual);
        sheet.getRange(i + 1, 1, 1, headers.length).setValues([valoresLinha]);

        LogsService.registrar(usuarioLogin, 'EDITAR_OCORRENCIA', 'SUCESSO', `Ocorrência ${idBusca} atualizada`, tokenRecebido);
        return { message: 'Ocorrência atualizada com sucesso!' };
      }
    }
    throw new Error('Ocorrência não encontrada na planilha.');
  }

  function excluir(id, usuarioLogin, tokenRecebido) {
    if (!id) throw new Error('ID da ocorrência não informado.');

    const sheet = obterAba();
    const { mapa } = obterEstruturaCabecalho(sheet);

    if (mapa.id === undefined) {
      throw new Error('A coluna "id" não foi encontrada no cabeçalho da planilha.');
    }

    const dados = sheet.getDataRange().getValues();
    const idBusca = String(id).trim();
    const colIdIndex = mapa.id;

    for (let i = 1; i < dados.length; i++) {
      if (String(dados[i][colIdIndex]).trim() === idBusca) {
        sheet.deleteRow(i + 1);
        LogsService.registrar(usuarioLogin, 'EXCLUIR_OCORRENCIA', 'SUCESSO', `Ocorrência ${idBusca} excluída`, tokenRecebido);
        return { message: 'Ocorrência excluída com sucesso!' };
      }
    }
    throw new Error('Ocorrência não encontrada para exclusão.');
  }

  return { listar, criar, editar, excluir };
})();
