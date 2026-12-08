// js/routes.js — Fonte única: Permissões, Roteamento, Lazy Loading, Command Palette e Sub-ações de Aluno
const PAGINAS_ERP = {
  dashboard: {
    titulo: 'Início / Dashboard',
    nomeCurto: 'Dashboard Gerencial',
    desc: 'Indicadores, gráficos e busca ativa',
    icone: '📊',
    keywords: 'inicio painel home graficos kpi',
    perfis: ['admin', 'editor', 'usuario'],
    arquivo: '../pages/dashboard.html',
    scripts: ['js/dashboardPage.js'],
    init: () => window.dashboardPage?.init?.()
  },

  'ficha-aluno': {
    titulo: 'Cadastros / Alunos / Ficha do Estudante',
    nomeCurto: 'Ficha do Estudante',
    desc: 'Prontuário completo do aluno',
    icone: '🪪',
    keywords: 'ficha dossie aluno',
    perfis: ['admin', 'editor'],
    ocultarNaBusca: true,
    acaoAluno: {
      ordem: 1,
      titulo: 'Abrir Ficha Completa',
      desc: 'Visualizar prontuário, dados cadastrais e histórico',
      atalho: 'Enter'
    },
    arquivo: '../pages/ficha-aluno.html',
    scripts: ['js/fichaAlunoPage.js'],
    init: () => window.FichaAlunoPage?.init?.()
  },

  alunos: {
    titulo: 'Cadastros / Alunos',
    nomeCurto: 'Cadastro de Alunos',
    desc: 'Listagem, cadastro e edição de estudantes',
    icone: '🎓',
    keywords: 'estudantes matricula turma',
    perfis: ['admin', 'editor'],
    // Mapeamento direto para o backend (herda 'perfis' se não houver exceção)
    recursosGet: ['alunos'],
    acoesPost: ['criar_aluno', 'editar_aluno'],
    acoesApi: ['criar_aluno', 'editar_aluno', 'excluir_aluno'],
    regrasEspecificas: {
      excluir_aluno: ['admin'] // Apenas admin pode excluir aluno
    },
    acaoAluno: {
      ordem: 2,
      icone: '📄',
      titulo: 'Emitir Dossiê Completo (PDF)',
      desc: 'Gerar relatório A4 unificado com QR Code de autenticidade',
      atalho: 'PDF',
      executar: async (aluno) => {
        if (window.ScriptLoader && typeof DossieAlunoManager === 'undefined') {
          await ScriptLoader.carregar('js/dossieAlunoManager.js', { versao: '4' });
        }
        if (typeof DossieAlunoManager !== 'undefined' && typeof DossieAlunoManager.emitir === 'function') {
          await DossieAlunoManager.emitir(aluno);
        } else if (typeof Toast !== 'undefined') {
          Toast.erro('Módulo Indisponível', 'O gerador de Dossiê não pôde ser carregado.');
        }
      }
    },
    arquivo: '../pages/alunos.html',
    scripts: ['js/alunosPage.js'],
    init: () => window.AlunosPage?.init?.()
  },

  frequencia: {
    titulo: 'Controle de Frequência',
    nomeCurto: 'Frequências',
    desc: 'Lançamento de chamada diária, histórico e alertas de busca ativa',
    icone: 'calendar-check',
    keywords: ['frequencia', 'chamada', 'falta', 'presenca', 'busca ativa'],
    perfis: ['admin', 'editor'],
    recursosGet: ['frequencia', 'busca_ativa'],
    acoesPost: ['criar_ocorrencia', 'editar_ocorrencia'],
    regrasEspecificas: {
      excluir_ocorrencia: ['admin']
    },
    acaoAluno: {
      ordem: 1,
      titulo: 'Abrir Ficha Completa',
      desc: 'Visualizar prontuário, dados cadastrais e histórico',
      atalho: 'Enter'
    },
    arquivo: '../pages/frequencia.html',
    scripts: ['js/frequenciaPage.js'],
    init: () => window.FrequenciaPage?.init()
  },

  ocorrencias: {
    titulo: 'Pedagógico / Ocorrências',
    nomeCurto: 'Ocorrências Disciplinares',
    desc: 'Registros disciplinares, méritos e notificações',
    icone: '⚠️',
    keywords: 'advertencia suspensao merito disciplina',
    perfis: ['admin', 'editor'],
    recursosGet: ['ocorrencias'],
    acoesPost: ['criar_ocorrencia', 'editar_ocorrencia'],
    acoesApi: ['criar_ocorrencia', 'editar_ocorrencia', 'excluir_ocorrencia'],
    regrasEspecificas: {
      excluir_ocorrencia: ['admin']
    },
    acaoAluno: {
      ordem: 3,
      titulo: 'Registrar Ocorrência',
      desc: 'Abrir tela de ocorrências já vinculado a este estudante',
      atalho: 'Novo',
      hashDestino: (aluno) => `#ocorrencias?acao=novo&mat=${encodeURIComponent(aluno.matricula || '')}`
    },
    arquivo: '../pages/ocorrencias.html',
    scripts: ['js/ocorrenciasPage.js'],
    init: () => window.OcorrenciasPage?.init?.()
  },

  atendimentos: {
    titulo: 'Acadêmico / Atendimentos à Família',
    nomeCurto: 'Atendimentos à Família',
    desc: 'Registro de reuniões e acompanhamentos',
    icone: '🤝',
    keywords: 'familia pais reuniao atendimento',
    perfis: ['admin', 'editor'],
    acaoAluno: {
      ordem: 4,
      titulo: 'Registrar Atendimento à Família',
      desc: 'Agendar ou lançar atendimento aos responsáveis',
      atalho: 'Novo',
      hashDestino: (aluno) => `#atendimentos?acao=novo&mat=${encodeURIComponent(aluno.matricula || '')}`
    },
    arquivo: '../pages/atendimentos.html',
    scripts: ['js/atendimentosPage.js'],
    init: () => window.AtendimentosPage?.init?.()
  },

  frequencias: {
    titulo: 'Controle de Frequência',
    nomeCurto: 'Frequência & Chamada',
    desc: 'Controle diário de presença e faltas',
    icone: '📅',
    keywords: 'chamada presenca falta evasao',
    perfis: ['admin'],
    acaoAluno: {
      ordem: 5,
      titulo: 'Ver Frequência & Chamada',
      desc: 'Consultar histórico de presenças e faltas do estudante',
      atalho: 'Ir',
      hashDestino: (aluno) => `#frequencias?mat=${encodeURIComponent(aluno.matricula || '')}`
    },
    arquivo: '../pages/frequencias.html',
    scripts: ['js/frequenciaPage.js'],
    init: () => window.FrequenciaPage?.init?.()
  },

  secretaria: {
    titulo: 'Secretaria',
    nomeCurto: 'Secretaria Escolar',
    desc: 'Protocolos de atendimento e documentos',
    icone: '🗂️',
    keywords: 'protocolo declaracao historico',
    perfis: ['admin'],
    arquivo: '../pages/secretaria.html',
    scripts: ['js/secretariaPage.js'],
    init: () => window.SecretariaPage?.init?.()
  },

  documentos: {
    titulo: 'Relatórios / Documentos Emitidos',
    nomeCurto: 'Documentos Emitidos',
    desc: 'Consulta, validação e revogação de documentos',
    icone: '📄',
    keywords: 'qrcode autenticidade revogar declaracao',
    perfis: ['admin', 'editor'],
    arquivo: '../pages/documentos.html',
    scripts: ['js/documentoAutenticacao.js', '../js/documentosEmitidosPage.js'],
    init: () => window.DocumentosEmitidosPage?.init?.()
  },

  rel1: {
    titulo: 'Central de Relatórios',
    nomeCurto: 'Central de Relatórios',
    desc: 'Emissão de relatórios e declarações',
    icone: '📑',
    keywords: 'imprimir pdf relatorio',
    perfis: ['admin'],
    arquivo: '../pages/rel1.html',
    scripts: ['js/relatoriosPage.js'],
    init: () => window.RelatoriosPage?.init?.()
  },

  escola: {
    titulo: 'Escola / Dados da Escola',
    nomeCurto: 'Dados da Escola',
    desc: 'Dados institucionais, CNPJ, INEP e logotipo',
    icone: '🏫',
    keywords: 'cabecalho logo cnpj inep endereco',
    perfis: ['admin', 'editor'],
    arquivo: '../pages/escola.html',
    scripts: ['js/escolaPage.js'],
    init: () => window.EscolaPage?.init?.()
  },

  usuarios: {
    titulo: 'Cadastros / Usuários',
    nomeCurto: 'Gestão de Usuários',
    desc: 'Contas de acesso, cargos e permissões',
    icone: '👥',
    keywords: 'login senha admin perfil',
    perfis: ['admin'],
    arquivo: '../pages/usuarios.html',
    scripts: ['js/usuariosPage.js'],
    init: () => window.UsuariosPage?.init?.()
  },

  logs: {
    titulo: 'Auditoria / Logs de Acesso',
    nomeCurto: 'Logs de Auditoria',
    desc: 'Histórico de acessos, IPs e ações no sistema',
    icone: '🛡️',
    keywords: 'seguranca ip acesso historico',
    perfis: ['admin'],
    arquivo: '../pages/logs.html',
    scripts: ['js/logsPage.js'],
    init: () => window.LogsPage?.init?.()
  },

  importacao: {
    titulo: 'Importação em Lote & Turmas',
    nomeCurto: 'Importação em Lote',
    desc: 'Importação de planilhas de alunos e turmas',
    icone: '📥',
    keywords: 'csv excel planilha importar turmas',
    perfis: ['admin'],
    arquivo: '../pages/importacao.html',
    scripts: ['js/importacaoPage.js'],
    init: () => window.ImportacaoPage?.init?.()
  },

  configuracoes: {
    titulo: 'Configurações do Sistema',
    nomeCurto: 'Configurações do Sistema',
    desc: 'Processos, relatórios, lixeira e auditoria',
    icone: '⚙️',
    keywords: 'lixeira quarentena backup sistema',
    perfis: ['admin'],
    arquivo: '../pages/sistema-config.html',
    scripts: ['js/sistemaConfigPage.js','../js/ConfigLayoutsImpressaoModal.js'],
    init: () => window.SistemaConfigPage?.init?.()
  },

  perfil: {
    titulo: 'Usuário / Meu Perfil',
    nomeCurto: 'Meu Perfil',
    desc: 'Alteração de senha e dados da conta',
    icone: '👤',
    keywords: 'conta senha foto perfil',
    perfis: ['admin', 'editor', 'usuario'],
    arquivo: '../pages/perfil.html',
    scripts: ['js/perfilPage.js'],
    init: () => window.PerfilPage?.init?.()
  }

};

// No final do routes.js:
window.gerarMapaPermissoesBackend = function () {
  const mapa = {
    admin: { telas: [], acoes: ['salvar_sistema_config', 'importar_alunos_lote', 'lixeira_restaurar', 'lixeira_excluir_definitivo', 'limpar_logs', 'registrar_log', 'sincronizar_permissoes_erp'] },
    editor: { telas: [], acoes: ['registrar_log'] },
    usuario: { telas: [], acoes: ['registrar_log'] }
  };

  Object.entries(PAGINAS_ERP).forEach(([rota, cfg]) => {
    (cfg.perfis || []).forEach((nivel) => {
      if (!mapa[nivel]) return;
      if (!mapa[nivel].telas.includes(rota)) {
        mapa[nivel].telas.push(rota);
      }
      (cfg.acoesApi || []).forEach((acao) => {
        if (!mapa[nivel].acoes.includes(acao)) {
          mapa[nivel].acoes.push(acao);
        }
      });
    });
  });

  return mapa;
};