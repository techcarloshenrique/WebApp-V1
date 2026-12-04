const SistemaConfigService = (() => {
  const CABECALHO = ['chave', 'valor', 'atualizado_por', 'atualizado_em'];

  const PADROES = {
    tempo_sessao_horas: '8',
    intervalo_sync_dashboard: '60',
    itens_por_pagina_padrao: '10',
    tipos_ocorrencia: 'Disciplinar, Pedagógica, Atraso, Uniforme, Elogio / Mérito, Outro',
    series_disponiveis: '1º Ano, 2º Ano, 3º Ano',
    turnos_disponiveis: 'Manhã, Tarde, Noite, Integral',
    exigir_notificacao_grave: 'Sim',
    modo_manutencao: 'Não'
  };

  function obterSpreadsheet_() {
    const id = (typeof CONFIG !== 'undefined') ? (CONFIG.SHEET_ID || CONFIG.PLANILHA_ID) : null;
    return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  }

  function obterAba() {
    const ss = obterSpreadsheet_();
    let sheet = ss.getSheetByName(CONFIG.ABAS.SISTEMA_CONFIG);

    if (!sheet) {
      sheet = ss.insertSheet(CONFIG.ABAS.SISTEMA_CONFIG);
      sheet.appendRow(CABECALHO);
      sheet.getRange(1, 1, 1, CABECALHO.length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
    return sheet;
  }

  function obter() {
    const sheet = obterAba();
    const dados = sheet.getDataRange().getValues();
    const config = { ...PADROES };

    if (dados.length > 1) {
      for (let i = 1; i < dados.length; i++) {
        const chave = String(dados.at(i).at(0) || '').trim();
        const valor = dados.at(i).at(1);
        if (chave) {
          config[chave] = valor !== undefined && valor !== null ? String(valor) : '';
        }
      }
    }
    return config;
  }

  function salvar(payload, usuarioLogin, tokenRecebido) {
    const sheet = obterAba();
    const tz = (typeof CONFIG !== 'undefined' && CONFIG.TIMEZONE) ? CONFIG.TIMEZONE : Session.getScriptTimeZone();
    const agora = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');

    const chavesValidas = Object.keys(PADROES);
    const linhas = chavesValidas.map(chave => [
      chave,
      payload[chave] !== undefined ? String(payload[chave]).trim() : PADROES[chave],
      String(usuarioLogin || 'sistema'),
      agora
    ]);

    if (sheet.getLastRow() > 1) {
      sheet.getRange(2, 1, sheet.getLastRow() - 1, CABECALHO.length).clearContent();
    }
    sheet.getRange(2, 1, linhas.length, CABECALHO.length).setValues(linhas);

    if (typeof LogsService !== 'undefined') {
      LogsService.registrar(usuarioLogin, 'SALVAR_SISTEMA_CONFIG', 'SUCESSO', 'Parâmetros do sistema atualizados', tokenRecebido);
    }

    return { message: 'Parâmetros do sistema salvos com sucesso!', data: obter() };
  }

  function limparLogsAntigos(diasManter = 30, usuarioLogin = 'sistema', tokenRecebido = '') {
    const abaLogs = (typeof CONFIG !== 'undefined' && CONFIG.ABAS && CONFIG.ABAS.LOGS) ? CONFIG.ABAS.LOGS : 'logs_sistema';
    const ss = obterSpreadsheet_();

    const sheet = ss.getSheetByName(abaLogs);
    if (!sheet || sheet.getLastRow() <= 1) {
      return { message: 'Nenhum log encontrado para limpeza.', removidos: 0 };
    }

    if (String(diasManter).toLowerCase() === 'todos') {
      const removidos = sheet.getLastRow() - 1;
      sheet.getRange(2, 1, removidos, sheet.getLastColumn()).clearContent();
      
      // Mantém pelo menos a linha 2 vazia para evitar erro do Apps Script ao deletar todas as linhas não congeladas
      if (removidos > 1) {
        sheet.deleteRows(3, removidos - 1);
      }

      if (typeof LogsService !== 'undefined') {
        LogsService.registrar(usuarioLogin, 'LIMPAR_LOGS', 'SUCESSO', `Limpeza total executada (${removidos} registro(s) removidos)`, tokenRecebido);
      }

      return { message: `Todos os ${removidos} registro(s) de log foram removidos.`, removidos };
    }

    const dados = sheet.getDataRange().getValues();
    const limiteMs = Date.now() - (Math.max(1, Number(diasManter)) * 24 * 60 * 60 * 1000);
    const cabecalho = dados.at(0);
    const mantidos = [cabecalho];
    let removidos = 0;

    for (let i = 1; i < dados.length; i++) {
      const linha = dados.at(i);
      const dataStr = String(linha.at(0) || '').trim();
      const dt = new Date(dataStr.replace(' ', 'T'));
      if (!Number.isNaN(dt.getTime()) && dt.getTime() < limiteMs) {
        removidos++;
      } else {
        mantidos.push(linha);
      }
    }

    if (removidos > 0) {
      sheet.clearContents();
      sheet.getRange(1, 1, mantidos.length, cabecalho.length).setValues(mantidos);
      sheet.getRange(1, 1, 1, cabecalho.length).setFontWeight('bold');
    }

    if (typeof LogsService !== 'undefined') {
      LogsService.registrar(usuarioLogin, 'LIMPAR_LOGS', 'SUCESSO', `${removidos} log(s) com mais de ${diasManter} dias removidos`, tokenRecebido);
    }

    return { message: `${removidos} registro(s) de log antigo(s) removidos.`, removidos };
  }

  return { obter, salvar, limparLogsAntigos };
})();
