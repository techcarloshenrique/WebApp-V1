const WhatsAppHelper = (() => {
  const TEMPLATES = {
    busca_ativa: (a, extra) =>
      `Olá! Somos da coordenação da escola. Notamos que o(a) estudante ${a.nome} (${a.serie || ''} ${a.turma || ''}) acumulou ${extra || '3'} faltas consecutivas. Está tudo bem? Gostaríamos de conversar.`,
    ocorrencia: (a, extra) =>
      `Olá! Aqui é da coordenação escolar. Informamos que foi registrada uma ocorrência (${extra || 'pedagógica/disciplinar'}) envolvendo o(a) estudante ${a.nome}. Solicitamos o comparecimento do responsável na escola para ciência e acompanhamento.`,
    convocacao: (a, extra) =>
      `Olá! A equipe pedagógica solicita o comparecimento do responsável pelo(a) estudante ${a.nome} (${a.serie || ''} ${a.turma || ''}) para uma reunião individual${extra ? ' no dia ' + extra : ''}. Por favor, confirme o recebimento.`,
    geral: (a) =>
      `Olá! Somos da secretaria/coordenação escolar e gostaríamos de tratar de um assunto referente ao(à) estudante ${a.nome}.`
  };

  function enviar({ aluno, tipo = 'geral', extra = '', registrarAtendimento = true }) {
    if (!aluno || !aluno.telefone) {
      if (typeof Toast !== 'undefined') Toast.aviso('Sem Telefone', 'Este estudante não possui telefone cadastrado.');
      return;
    }

    let fone = String(aluno.telefone).replace(/\D/g, '');
    if (fone.length === 10 || fone.length === 11) fone = '55' + fone;

    const gerador = TEMPLATES[tipo] || TEMPLATES.geral;
    const texto = gerador(aluno, extra);
    window.open(`https://wa.me{fone}?text=${encodeURIComponent(texto)}`, '_blank');

    if (registrarAtendimento && aluno.matricula && typeof erpApiPost === 'function') {
      erpApiPost({
        acao: 'criar_atendimento',
        matricula: aluno.matricula,
        aluno_nome: aluno.nome || '',
        serie: aluno.serie || '',
        turma: aluno.turma || '',
        turno: aluno.turno || '',
        canal: 'WhatsApp',
        assunto: `Contato via WhatsApp (${tipo})`,
        resumo: texto
      }).catch(() => {});
    }
  }

  return { enviar };
})();
