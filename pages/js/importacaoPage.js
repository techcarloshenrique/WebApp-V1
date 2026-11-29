const ImportacaoPage = (() => {
  let alunosValidados = [];

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function init() {
    alunosValidados = [];
  }

  function baixarModeloCSV() {
    const conteudo = '\uFEFFMatricula;Nome;CPF;Curso;Serie;Turma;Turno;Telefone;Email\n2026001;Maria Clara Oliveira;000.000.000-00;Ensino Médio;1º Ano;A;Manhã;(85) 99999-0000;maria@email.com';
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-importacao-alunos.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function lerArquivoCSV(event) {
    const file = event.target.files?.at(0);
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const textarea = document.getElementById('imp-texto-bruto');
      if (textarea) textarea.value = e.target?.result || '';
      processarPrevia();
    };
    reader.readAsText(file, 'UTF-8');
  }

  function processarPrevia() {
    const texto = (document.getElementById('imp-texto-bruto')?.value || '').trim();
    if (!texto) {
      if (typeof Toast !== 'undefined') Toast.aviso('Texto Vazio', 'Cole os dados ou selecione um arquivo CSV.');
      return;
    }

    const linhas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    alunosValidados = [];

    linhas.forEach((linha, idx) => {
      const separador = linha.includes('\t') ? '\t' : (linha.includes(';') ? ';' : ',');
      const cols = linha.split(separador).map(c => c.replace(/^"|"$/g, '').trim());

      const mat = cols.at(0) || '';
      const nome = cols.at(1) || '';

      // Ignora linha de cabeçalho se existir
      if (idx === 0 && mat.toLowerCase().includes('matric')) return;
      if (!mat || !nome) return;

      alunosValidados.push({
        matricula: mat,
        nome,
        cpf: cols.at(2) || '',
        curso: cols.at(3) || '',
        serie: cols.at(4) || '',
        turma: cols.at(5) || '',
        turno: cols.at(6) || 'Manhã',
        telefone: cols.at(7) || '',
        email: cols.at(8) || '',
        status: 'ativo'
      });
    });

    const wrap = document.getElementById('imp-previa-wrap');
    const tbody = document.getElementById('imp-previa-tbody');
    const btnConfirmar = document.getElementById('imp-btn-confirmar');
    const spanQtd = document.getElementById('imp-qtd-validos');

    if (!alunosValidados.length) {
      if (typeof Toast !== 'undefined') Toast.erro('Formato Inválido', 'Nenhuma linha válida encontrada (Matrícula e Nome são obrigatórios).');
      if (wrap) wrap.style.display = 'none';
      if (btnConfirmar) btnConfirmar.style.display = 'none';
      return;
    }

    if (spanQtd) spanQtd.textContent = alunosValidados.length;
    if (btnConfirmar) btnConfirmar.style.display = 'inline-flex';
    if (wrap) wrap.style.display = 'block';

    if (tbody) {
      tbody.innerHTML = alunosValidados.slice(0, 50).map(a => `
        <tr>
          <td><strong>${escapeHTML(a.matricula)}</strong></td>
          <td>${escapeHTML(a.nome)}</td>
          <td>${escapeHTML([a.serie, a.turma].filter(Boolean).join(' • ') || '-')}</td>
          <td>${escapeHTML(a.turno)}</td>
          <td>${escapeHTML(a.telefone || '-')}</td>
        </tr>
      `).join('');
    }
  }

  async function enviarImportacao() {
    if (!alunosValidados.length) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Importando estudantes...');
    try {
      const res = await erpApiPost({
        acao: 'importar_alunos_lote',
        alunos: alunosValidados
      });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Importação Concluída', res.message);
        document.getElementById('imp-texto-bruto').value = '';
        document.getElementById('imp-previa-wrap').style.display = 'none';
        document.getElementById('imp-btn-confirmar').style.display = 'none';
        alunosValidados = [];
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Falha ao importar lote.');
      }
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  async function executarRemanejamento(event) {
    event.preventDefault();

    const serie_origem = document.getElementById('rem-serie-origem').value.trim();
    const turma_origem = document.getElementById('rem-turma-origem').value.trim();
    const turno_origem = document.getElementById('rem-turno-origem').value;
    const nova_serie = document.getElementById('rem-nova-serie').value.trim();
    const nova_turma = document.getElementById('rem-nova-turma').value.trim();
    const novo_status = document.getElementById('rem-novo-status').value;

    const ok = await ModalAlert.confirmar(
      'Confirmar Remanejamento',
      `Deseja atualizar em massa todos os estudantes ativos de "${serie_origem}"${turma_origem ? ' Turma ' + turma_origem : ''}?`,
      'Sim, executar',
      'Cancelar'
    );
    if (!ok) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Atualizando turmas...');
    try {
      const res = await erpApiPost({
        acao: 'remanejar_turma',
        serie_origem,
        turma_origem,
        turno_origem,
        nova_serie,
        nova_turma,
        novo_status
      });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Concluído', res.message);
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Falha ao remanejar turma.');
      }
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return { init, baixarModeloCSV, lerArquivoCSV, processarPrevia, enviarImportacao, executarRemanejamento };
})();
