function configurarSistemaInicial() {
  const ss = SpreadsheetApp.openById(CONFIG.SHEET_ID);

  // 1. Configuração da aba de DADOS DA ESCOLA
  const cabecalhoEscola = [
    'id',
    'nome',
    'subtitulo',
    'cnpj',
    'inep',
    'telefone',
    'email',
    'endereco',
    'logo',
    'atualizado_por',
    'atualizado_em'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.ESCOLA || 'escola', cabecalhoEscola);

  // 2. Configuração da aba de USUÁRIOS
  const cabecalhoUsuarios = [
    'login',
    'nome',
    'cargo',
    'senha',
    'nivel_acesso',
    'status',
    'token',
    'token_expira',
    'foto'
  ];
  const sheetUsuarios = criarOuObterAba(ss, CONFIG.ABAS.USUARIOS || 'usuarios', cabecalhoUsuarios);

  // 3. Configuração da aba de ALUNOS
  const cabecalhoAlunos = [
    'id',
    'nome',
    'matricula',
    'cpf',
    'filicaco1',
    'filiacao2',
    'data_nascimento',
    'nee',
    'endereco',
    'email',
    'telefone',
    'whatsapp',
    'serie',
    'turma',
    'turno',
    'status',
    'data_cadastro'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.ALUNOS || 'alunos', cabecalhoAlunos);

  // 4. Configuração da aba de OCORRÊNCIAS
  const cabecalhoOcorrencias = [
    'id',
    'data_ocorrencia',
    'matricula',
    'aluno_nome',
    'envolvidos',
    'serie',
    'turma',
    'turno',
    'tipo',
    'gravidade',
    'descricao',
    'responsavel_notificado',
    'status',
    'registrado_por'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.OCORRENCIAS || 'ocorrencias', cabecalhoOcorrencias);

  // 5. Configuração da aba de ATENDIMENTOS À FAMÍLIA
  const cabecalhoAtendimento = [
    'id',
    'data',
    'matricula',
    'aluno_nome',
    'serie',
    'turma',
    'turno',
    'canal',
    'responsavel_atendido',
    'assunto',
    'encaminhamento',
    'resumo',
    'registrado_por'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.ATENDIMENTOS || 'atendimentos', cabecalhoAtendimento);

  // 6. Configuração da aba de FREQUÊNCIA DIÁRIA
  const cabecalhoFrequencia = [
    'id',
    'data',
    'matricula',
    'aluno_nome',
    'serie',
    'turma',
    'turno',
    'status',
    'justificativa',
    'registrado_por'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.FREQUENCIA || 'frequencia', cabecalhoFrequencia);

  // 7. Configuração da aba de PARÂMETROS DO SISTEMA
  const cabecalhoSistemaConfig = [
    'chave',
    'valor',
    'atualizado_por',
    'atualizado_em'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.SISTEMA_CONFIG || 'sistema_config', cabecalhoSistemaConfig);

  // 8. Configuração da aba de LOGS DE ACESSO
  const cabecalhoLogs = [
    'data_hora',
    'usuario',
    'acao',
    'status',
    'detalhes',
    'token'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.LOGS || 'logs', cabecalhoLogs);

  // 9. Configuração da aba de VALIDAÇÃO DE DOCUMENTOS
  const cabecalhoValDocs = [
    'codigo_hash',
    'tipo_documento',
    'titular_referencia',
    'status',
    'data_emissao',
    'status'
  ];
  criarOuObterAba(ss, CONFIG.ABAS.VALIDACAO_DOCUMENTOS || 'validacao_documentos', cabecalhoValDocs);

  // 10. Criação do usuário ADMIN inicial (alinhado com as 9 colunas de cabecalhoUsuarios)
  const dadosUsuarios = sheetUsuarios.getDataRange().getValues();
  const adminJaExiste = dadosUsuarios.slice(1).some(
    row => String(row[0]).toLowerCase() === 'admin'
  );

  if (!adminJaExiste) {
    sheetUsuarios.appendRow([
      'admin',                    // login
      'Administrador',            // nome
      'Diretor',                  // cargo
      gerarHashSenha('123456'),   // senha criptografada (SHA-256 + Salt)
      'admin',                    // nivel_acesso
      'ativo',                    // status
      '',                         // token
      '',                         // token_expira
      ''                          // foto
    ]);

    LogsService.registrar(
      'sistema',
      'SETUP_INICIAL',
      'SUCESSO',
      'Abas criadas e usuário admin inicial cadastrado'
    );
  }

  Logger.log('Configuração inicial concluída com sucesso!');
}


/**
 * Cria a aba se não existir e garante os cabeçalhos formatados na linha 1
 */
function criarOuObterAba(spreadsheet, nomeAba, cabecalhos) {
  let sheet = spreadsheet.getSheetByName(nomeAba);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(nomeAba);
  }

  // Se a aba estiver vazia, insere e estiliza o cabeçalho
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(cabecalhos);
    const headerRange = sheet.getRange(1, 1, 1, cabecalhos.length);
    headerRange.setFontWeight('bold');
    headerRange.setBackground('#1e293b');
    headerRange.setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }

  return sheet;
}
