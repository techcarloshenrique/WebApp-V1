const CONFIG = {
  SHEET_ID: '1QYFXCobICVEoj5UJeqKPwcOO72uOY60SDb5J41y6Vb4',
  EXIGIR_TOKEN: true, // true = exige token | false = API aberta
  API_TOKEN: 'seu_token_super_secreto_aqui',
  PASSWORD_SALT: '463215',  // Mantenha fixa após criar usuários
  TOKEN_EXPIRACAO_HORAS: 1, // Validade do token gerado no login
  TIMEZONE: 'America/Fortalewza',
  ABAS: {
    ESCOLA: 'escola',
    USUARIOS: 'usuarios',
    ALUNOS: 'alunos',
    OCORRENCIAS: 'ocorrencias',
    DASHBOARD: 'dashboard',
    ATENDIMENTO: 'atendimentos',
    LOGS: 'logs_sistema',
    SISTEMA_CONFIG: 'sistema_config',
    VALIDACAO_DOCUMENTOS: 'validacao_documentos',
    CONFIG_RELATORIOS: 'config_relatorios',
    LIXEIRA: 'lixeira_registros'
  }
};

const PERMISSOES_POR_NIVEL = {
  admin: {
    telas: ['dashboard', 'escola', 'alunos', 'usuarios','ocorrencias', 'logs','lixeira'],
    acoes: [
      'criar_dados_escola',
      'salvar_dados_escola',
      'criar_usuario', 
      'editar_usuario', 
      'excluir_usuario', 
      'criar_aluno', 
      'editar_aluno', 
      'excluir_aluno',
      'criar_ocorrencia', 
      'editar_ocorrencia',
      'excluir_ocorrencia', 
      'salvar_sistema_config',
      'criar_atendimento',
      'editar_atendimento',
      'excluir_atendimento',
      'criar_config_relatorio',
      'editar_config_relatorio',
      'excluir_config_relatorio',
      'importar_alunos_lote',
      'registrar_validacao_documento',
      'revogar_documento',
      'lixeira_restaurar',
      'lixeira_excluir_definitivo',
      'limpar_logs',
      'registrar_log']
  },
  editor: {
    telas: ['dashboard','ocorrencias', 'alunos'],
    acoes: [
      'criar_dados_escola',
      'salvar_dados_escola',
      'criar_aluno', 
      'editar_aluno', 
      'excluir_aluno',
      'criar_ocorrencia', 
      'editar_ocorrencia',
      'excluir_ocorrencia', 
      'criar_atendimento',
      'editar_atendimento',
      'excluir_atendimento',
      'registrar_validacao_documento',
      'revogar_documento',
      'registrar_log'
      ]
  },
  usuario: {
    telas: ['dashboard'],
    acoes: ['registrar_log']
  }
};

function usuarioTemPermissao(usuario, tipo, alvo) {
  const nivel = String(usuario?.nivel_acesso || 'usuario').toLowerCase();
  const regras = PERMISSOES_POR_NIVEL[nivel] || PERMISSOES_POR_NIVEL.usuario;
  return regras[tipo]?.includes(alvo) || false;
}

function gerarHashSenha(senhaTexto) {
  if (!senhaTexto) return '';
  const rawHash = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(senhaTexto) + CONFIG.PASSWORD_SALT,
    Utilities.Charset.UTF_8
  );
  return rawHash
    .map(byte => ('0' + (byte & 0xff).toString(16)).slice(-2))
    .join('');
}


function getSheet(nomeAba) {
  const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);
  const sheet = ss.getSheetByName(nomeAba);
  if (!sheet) throw new Error(`Aba "${nomeAba}" não encontrada na planilha.`);
  return sheet;
}

function lerTabelaGenerica(nomeAba) {
  const sheet = getSheet(nomeAba);
  const rows = sheet.getDataRange().getValues();
  if (rows.length < 2) return [];

  const headers = rows[0];
  return rows.slice(1).map((row, idx) => {
    const item = { _row: idx + 2 };
    headers.forEach((h, i) => item[h] = row[i]);
    return item;
  });
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
