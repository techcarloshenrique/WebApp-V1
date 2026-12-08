// ImpressaoService.gs (Atualizado - Parte 1/2)
const ImpressaoService = (() => {
  const ABA_CONFIG = 'Config_Impressoes';
  const ABA_LOGS = 'Logs_Impressao';

  const CABECALHO_CONFIG = [
    'id',
    'chave',
    'rotulo',
    'arquivo',
    'tela',
    'storage_key',
    'tipo_papel',
    'orientacao',
    'cabecalho',
    'repete_cabecalho',
    'rodape',
    'ordem',
    'exige_selecao',
    'exige_pin',
    'ativo',
    'atualizado_em',
    'atualizado_por'
  ];

  const CABECALHO_LOGS = [
    'id',
    'data_hora',
    'usuario',
    'modelo_id',
    'chave',
    'rotulo',
    'tela',
    'tipo_papel',
    'orientacao',
    'quantidade_registros',
    'autorizado_por'
  ];

  function garantirColunas(aba, cabecalhoEsperado) {
    const ultimaCol = aba.getLastColumn();
    if (ultimaCol === 0) {
      aba.getRange(1, 1, 1, cabecalhoEsperado.length).setValues([cabecalhoEsperado]);
      aba.setFrozenRows(1);
      return cabecalhoEsperado;
    }

    const headers = aba.getRange(1, 1, 1, ultimaCol).getValues()[0].map((h) => String(h).trim());
    cabecalhoEsperado.forEach((col) => {
      if (!headers.includes(col)) {
        const novaCol = headers.length + 1;
        aba.getRange(1, novaCol).setValue(col);
        headers.push(col);
      }
    });
    return headers;
  }

  function obterAba(nomeAba, cabecalho) {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let aba = ss.getSheetByName(nomeAba);
    if (!aba) {
      aba = ss.insertSheet(nomeAba);
    }
    garantirColunas(aba, cabecalho);
    return aba;
  }

  function listar() {
    const aba = obterAba(ABA_CONFIG, CABECALHO_CONFIG);
    const ultimaLinha = aba.getLastRow();
    if (ultimaLinha < 2) return { data: [] };

    const headers = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0].map((h) => String(h).trim());
    const valores = aba.getRange(2, 1, ultimaLinha - 1, headers.length).getValues();
    const lista = [];

    for (let i = 0; i < valores.length; i++) {
      const linha = valores[i];
      if (!linha[0] && !linha[1]) continue;

      const obj = {};
      headers.forEach((col, idx) => {
        obj[col] = linha[idx];
      });
      lista.push(obj);
    }

    lista.sort((a, b) => Number(a.ordem || 99) - Number(b.ordem || 99));
    return { data: lista };
  }
// ImpressaoService.gs (Atualizado - Parte 2/2)
  function normalizarBool(v, fallback) {
    if (typeof v === 'boolean') return v;
    const s = String(v ?? '').trim().toLowerCase();
    if (!s) return fallback;
    return ['true', '1', 'sim', 's', 'ativo', 'yes'].includes(s);
  }

  function salvar(body, usuarioLogin, token) {
    const dados = body?.dados || body || {};
    const aba = obterAba(ABA_CONFIG, CABECALHO_CONFIG);
    const headers = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0].map((h) => String(h).trim());

    const chave = String(dados.chave || '').trim().toUpperCase().replace(/\s+/g, '_');
    const rotulo = String(dados.rotulo || '').trim();
    const arquivo = String(dados.arquivo || '').trim();
    const tela = String(dados.tela || '').trim().toLowerCase().replace(/^#/, '');

    if (!chave || !rotulo || !arquivo || !tela) {
      throw new Error('Preencha todos os campos obrigatórios: Chave, Rótulo, Arquivo e Tela.');
    }

    const tipoPapel = ['A4', 'A5', 'CARTA'].includes(String(dados.tipo_papel || '').toUpperCase())
      ? String(dados.tipo_papel).toUpperCase()
      : 'A4';
    const orientacao = ['retrato', 'paisagem'].includes(String(dados.orientacao || '').toLowerCase())
      ? String(dados.orientacao).toLowerCase()
      : 'retrato';

    const ultimaLinha = aba.getLastRow();
    const valores = ultimaLinha >= 2
      ? aba.getRange(2, 1, ultimaLinha - 1, headers.length).getValues()
      : [];

    let id = String(dados.id || '').trim();
    let linhaAlvo = -1;

    for (let i = 0; i < valores.length; i++) {
      const idLinha = String(valores[i][0] || '').trim();
      const chaveLinha = String(valores[i][1] || '').trim().toUpperCase();

      if (id && idLinha === id) {
        linhaAlvo = i + 2;
      } else if (chaveLinha === chave && idLinha !== id) {
        throw new Error(`Já existe um modelo cadastrado com a chave "${chave}".`);
      }
    }

    if (!id) {
      const proximoNum = valores.length + 1;
      id = 'IMP-' + ('000' + proximoNum).slice(-3);
    }

    const mapaValores = {
      id,
      chave,
      rotulo,
      arquivo,
      tela,
      storage_key: String(dados.storage_key || '').trim(),
      tipo_papel: tipoPapel,
      orientacao,
      ordem: Number(dados.ordem || 1),
      exige_selecao: normalizarBool(dados.exige_selecao, false),
      exige_pin: normalizarBool(dados.exige_pin, false),
      ativo: normalizarBool(dados.ativo, true),
      atualizado_em: new Date(),
      atualizado_por: String(usuarioLogin || 'Sistema')
    };

    const registro = headers.map((col) => (mapaValores[col] !== undefined ? mapaValores[col] : ''));

    if (linhaAlvo > 0) {
      aba.getRange(linhaAlvo, 1, 1, headers.length).setValues([registro]);
    } else {
      aba.appendRow(registro);
    }

    if (typeof LogsService !== 'undefined') {
      LogsService.registrar(usuarioLogin, 'SALVAR_CONFIG_IMPRESSAO', 'SUCESSO', `Modelo ${id} (${chave}) salvo`, token);
    }

    return { id, message: 'Modelo de impressão salvo com sucesso.' };
  }

  function excluir(id, usuarioLogin, token) {
    const idAlvo = String(id || '').trim();
    if (!idAlvo) throw new Error('ID do modelo não informado.');

    const aba = obterAba(ABA_CONFIG, CABECALHO_CONFIG);
    const ultimaLinha = aba.getLastRow();
    if (ultimaLinha < 2) throw new Error('Registro não encontrado.');

    const ids = aba.getRange(2, 1, ultimaLinha - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (String(ids[i][0]).trim() === idAlvo) {
        aba.deleteRow(i + 2);
        if (typeof LogsService !== 'undefined') {
          LogsService.registrar(usuarioLogin, 'EXCLUIR_CONFIG_IMPRESSAO', 'SUCESSO', `Modelo ${idAlvo} removido`, token);
        }
        return { message: 'Modelo de impressão removido com sucesso.' };
      }
    }

    throw new Error('Registro não encontrado.');
  }

  function registrarLog(body, usuarioLogin) {
    const dados = body?.dados || body || {};
    const aba = obterAba(ABA_LOGS, CABECALHO_LOGS);
    const headers = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0].map((h) => String(h).trim());

    const mapaLog = {
      id: 'LOG-IMP-' + new Date().getTime(),
      data_hora: new Date(),
      usuario: String(usuarioLogin || 'Usuário'),
      modelo_id: String(dados.modelo_id || ''),
      chave: String(dados.chave || ''),
      rotulo: String(dados.rotulo || ''),
      tela: String(dados.tela || ''),
      tipo_papel: String(dados.tipo_papel || 'A4'),
      orientacao: String(dados.orientacao || 'retrato'),
      quantidade_registros: Number(dados.quantidade_registros || 0),
      autorizado_por: String(dados.autorizado_por || '')
    };

    aba.appendRow(headers.map((col) => (mapaLog[col] !== undefined ? mapaLog[col] : '')));
    return { id: mapaLog.id };
  }

  return { listar, salvar, excluir, registrarLog };
})();
