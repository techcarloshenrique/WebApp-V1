window.AlunoDrawer = window.AlunoDrawer || (() => {
  const cache = new Map();
  let matriculaAtual = null;
  let inicializado = false;

  function injetarEstilosEContainer() {
    if (document.getElementById('nexus-aluno-drawer')) return;

    const style = document.createElement('style');
    style.id = 'nexus-aluno-drawer-style';
    style.textContent = `
      .nexus-drawer-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.45);
        backdrop-filter: blur(2px);
        z-index: 1040;
        opacity: 0;
        visibility: hidden;
        transition: opacity 0.22s ease, visibility 0.22s ease;
      }
      .nexus-drawer-backdrop.aberto {
        opacity: 1;
        visibility: visible;
      }
      .nexus-drawer-painel {
        position: fixed;
        top: 0;
        right: 0;
        width: min(440px, 94vw);
        height: 100vh;
        background: var(--card-bg, #ffffff);
        color: var(--text-color, #0f172a);
        border-left: 1px solid var(--border-color, #e2e8f0);
        box-shadow: -10px 0 30px rgba(0, 0, 0, 0.18);
        z-index: 1050;
        display: flex;
        flex-direction: column;
        transform: translateX(100%);
        transition: transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nexus-drawer-painel.aberto {
        transform: translateX(0);
      }
      [data-theme="dark"] .nexus-drawer-painel {
        background: var(--card-bg, #1e293b);
        color: var(--text-color, #f1f5f9);
        border-left-color: var(--border-color, #334155);
      }
      .nexus-drawer-header {
        padding: 1.1rem 1.25rem;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .nexus-drawer-body {
        flex: 1;
        overflow-y: auto;
        padding: 1.25rem;
      }
      .nexus-drawer-footer {
        padding: 0.9rem 1.25rem;
        border-top: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
      }
      .nexus-drawer-card {
        border: 1px solid var(--border-color, #e2e8f0);
        border-radius: 10px;
        padding: 0.85rem;
        margin-bottom: 0.9rem;
        background: rgba(148, 163, 184, 0.05);
      }
      .nexus-drawer-trigger {
        cursor: pointer;
        text-decoration: none;
        color: inherit;
        transition: color 0.15s;
      }
      .nexus-drawer-trigger:hover {
        color: var(--primary-color, #2563eb);
        text-decoration: underline;
      }
    `;
    document.head.appendChild(style);

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <div id="nexus-drawer-backdrop" class="nexus-drawer-backdrop"></div>
      <aside id="nexus-aluno-drawer" class="nexus-drawer-painel" role="dialog" aria-modal="true" aria-labelledby="drawer-aluno-titulo">
        <div class="nexus-drawer-header">
          <div style="display: flex; align-items: center; gap: 0.5rem;">
            <span style="font-size: 1.1rem;">🪪</span>
            <h2 id="drawer-aluno-titulo" style="margin: 0; font-size: 1.05rem; font-weight: 700;">Resumo Rápido do Estudante</h2>
          </div>
          <div style="display: flex; gap: 0.35rem;">
            <button type="button" id="btn-drawer-recarregar" title="Atualizar dados" style="background: transparent; border: 1px solid var(--border-color, #cbd5e1); border-radius: 6px; padding: 0.25rem 0.55rem; cursor: pointer; color: inherit;">↻</button>
            <button type="button" id="btn-drawer-fechar" title="Fechar (Esc)" style="background: transparent; border: 1px solid var(--border-color, #cbd5e1); border-radius: 6px; padding: 0.25rem 0.6rem; cursor: pointer; color: inherit; font-weight: 700;">✕</button>
          </div>
        </div>
        <div id="nexus-drawer-conteudo" class="nexus-drawer-body"></div>
        <div id="nexus-drawer-rodape" class="nexus-drawer-footer"></div>
      </aside>
    `;
    document.body.appendChild(wrapper);

    document.getElementById('nexus-drawer-backdrop').addEventListener('click', fechar);
    document.getElementById('btn-drawer-fechar').addEventListener('click', fechar);
    document.getElementById('btn-drawer-recarregar').addEventListener('click', () => {
      if (matriculaAtual) {
        cache.delete(matriculaAtual);
        abrir(matriculaAtual, true);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('nexus-aluno-drawer')?.classList.contains('aberto')) {
        fechar();
      }
    });
  }
  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatarDataBR(iso) {
    if (!iso) return '-';
    const partes = String(iso).slice(0, 10).split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : iso;
  }

  function gerarIniciais(nome) {
    const partes = String(nome || 'AL').trim().split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  }

  function formatarLinkWhatsApp(telefone, nomeAluno) {
    let limpo = String(telefone || '').replace(/\D/g, '');
    if (!limpo) return null;
    if (limpo.length === 10 || limpo.length === 11) limpo = '55' + limpo;
    if (limpo.length < 12) return null;
    const texto = encodeURIComponent(`Olá! Entramos em contato pela coordenação escolar referente ao(à) estudante ${nomeAluno}.`);
    return `https://wa.me{limpo}?text=${texto}`;
  }

  function init() {
    if (inicializado) return;
    inicializado = true;
    injetarEstilosEContainer();

    // Delegação global para qualquer elemento com [data-aluno-drawer]
    document.addEventListener('click', (e) => {
      const gatilho = e.target.closest('[data-aluno-drawer]');
      if (!gatilho) return;
      e.preventDefault();
      const mat = gatilho.getAttribute('data-aluno-drawer');
      if (mat) abrir(mat);
    });
  }

  async function abrir(matricula, forcarRefresh = false) {
    injetarEstilosEContainer();
    const matLimpa = String(matricula || '').trim();
    if (!matLimpa) return;

    matriculaAtual = matLimpa;

    const backdrop = document.getElementById('nexus-drawer-backdrop');
    const painel = document.getElementById('nexus-aluno-drawer');
    const conteudo = document.getElementById('nexus-drawer-conteudo');
    const rodape = document.getElementById('nexus-drawer-rodape');

    backdrop.classList.add('aberto');
    painel.classList.add('aberto');

    if (!forcarRefresh && cache.has(matLimpa)) {
      renderizarDados(cache.get(matLimpa));
      return;
    }

    conteudo.innerHTML = `
      <div style="padding: 2.5rem 1rem; text-align: center; opacity: 0.7;">
        <div style="font-size: 1.5rem; margin-bottom: 0.5rem;">⏳</div>
        Carregando dossiê rápido da matrícula <strong>${escapeHTML(matLimpa)}</strong>...
      </div>
    `;
    rodape.innerHTML = '';

    try {
      const [resAluno, resFreq, resOcorr] = await Promise.all([
        erpApiGet({ recurso: 'alunos', busca: matLimpa, itensPorPagina: 15 }, { silencioso: true }),
        erpApiGet({ recurso: 'frequencia', matricula: matLimpa, itensPorPagina: 50 }, { silencioso: true }).catch(() => ({ data: [] })),
        erpApiGet({ recurso: 'ocorrencias', busca: matLimpa, itensPorPagina: 10 }, { silencioso: true }).catch(() => ({ data: [] }))
      ]);

      const listaAlunos = Array.isArray(resAluno.data) ? resAluno.data : (resAluno.itens || []);
      const aluno = listaAlunos.find(a => String(a.matricula || '').trim().toLowerCase() === matLimpa.toLowerCase()) || listaAlunos[0];

      if (!aluno) {
        conteudo.innerHTML = `<div style="padding: 2rem; text-align: center; color: #ef4444;">Estudante com matrícula <strong>${escapeHTML(matLimpa)}</strong> não encontrado.</div>`;
        return;
      }

      const frequencias = (Array.isArray(resFreq.data) ? resFreq.data : (resFreq.itens || []))
        .filter(f => String(f.matricula || '').trim().toLowerCase() === matLimpa.toLowerCase());

      const ocorrencias = (Array.isArray(resOcorr.data) ? resOcorr.data : (resOcorr.itens || []))
        .filter(o => String(o.matricula || '').trim().toLowerCase() === matLimpa.toLowerCase());

      const pacote = { aluno, frequencias, ocorrencias };
      cache.set(matLimpa, pacote);

      if (matriculaAtual === matLimpa) {
        renderizarDados(pacote);
      }
    } catch (err) {
      conteudo.innerHTML = `<div style="padding: 1.5rem; color: #ef4444;">Erro ao carregar dados: ${escapeHTML(err.message)}</div>`;
    }
  }
  function renderizarDados({ aluno, frequencias, ocorrencias }) {
    const conteudo = document.getElementById('nexus-drawer-conteudo');
    const rodape = document.getElementById('nexus-drawer-rodape');

    const nome = aluno.nome || 'Estudante';
    const mat = String(aluno.matricula || '').trim();
    const iniciais = gerarIniciais(nome);
    const linkWhats = formatarLinkWhatsApp(aluno.whatsapp || aluno.telefone, nome);

    let presencas = 0, faltas = 0, justificadas = 0, atrasos = 0;
    frequencias.forEach(f => {
      const st = String(f.status || '').toUpperCase();
      if (st === 'PRESENTE') presencas++;
      else if (st === 'FALTA') faltas++;
      else if (st === 'FALTA_JUSTIFICADA') justificadas++;
      else if (st === 'ATRASO') atrasos++;
    });

    const totalAulas = presencas + faltas + justificadas + atrasos;
    const freqPct = totalAulas > 0 ? (((presencas + justificadas + atrasos) / totalAulas) * 100).toFixed(1) : '100.0';
    const corFreq = Number(freqPct) < 75 ? '#dc2626' : (Number(freqPct) < 85 ? '#d97706' : '#16a34a');

    const ultimasFaltas = frequencias
      .filter(f => ['FALTA', 'FALTA_JUSTIFICADA', 'ATRASO'].includes(String(f.status || '').toUpperCase()))
      .slice(0, 4);

    conteudo.innerHTML = `
      <div style="display: flex; align-items: center; gap: 0.9rem; margin-bottom: 1.1rem;">
        <div style="width: 52px; height: 52px; border-radius: 50%; background: var(--primary-color, #2563eb); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 1.1rem; flex-shrink: 0;">
          ${escapeHTML(iniciais)}
        </div>
        <div style="min-width: 0;">
          <h3 style="margin: 0; font-size: 1.05rem; font-weight: 700; line-height: 1.25;">${escapeHTML(nome)}</h3>
          <div style="font-size: 0.82rem; opacity: 0.8; margin-top: 0.2rem;">
            Matrícula: <strong style="font-family: monospace;">${escapeHTML(mat)}</strong> · ${escapeHTML(aluno.status || 'Ativo')}
          </div>
          <div style="font-size: 0.82rem; opacity: 0.85; margin-top: 0.15rem;">
            ${escapeHTML(aluno.serie || '-')} · Turma ${escapeHTML(aluno.turma || '-')} (${escapeHTML(aluno.turno || '-')})
          </div>
        </div>
      </div>

      ${aluno.nee && String(aluno.nee).toLowerCase() !== 'não' && String(aluno.nee).toLowerCase() !== 'nao' ? `
        <div style="background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; padding: 0.5rem 0.75rem; border-radius: 8px; font-size: 0.8rem; font-weight: 600; margin-bottom: 0.9rem;">
          ⚠️ Atenção Pedagógica / NEE: ${escapeHTML(aluno.nee)}
        </div>
      ` : ''}

      <div class="nexus-drawer-card">
        <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; opacity: 0.65; margin-bottom: 0.45rem;">Responsáveis & Contato</div>
        <div style="font-size: 0.85rem; margin-bottom: 0.3rem;">
          <strong>Filiação:</strong> ${escapeHTML(aluno.filiacao1 || aluno.filicaco1 || '-')} ${aluno.filiacao2 ? `/ ${escapeHTML(aluno.filiacao2)}` : ''}
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem; font-size: 0.85rem;">
          <span><strong>Tel/WhatsApp:</strong> ${escapeHTML(aluno.whatsapp || aluno.telefone || 'Não cadastrado')}</span>
          ${linkWhats ? `
            <a href="${linkWhats}" target="_blank" rel="noopener noreferrer" style="background: #16a34a; color: #fff; text-decoration: none; padding: 0.28rem 0.65rem; border-radius: 6px; font-size: 0.78rem; font-weight: 600;">
              💬 WhatsApp
            </a>
          ` : ''}
        </div>
      </div>

      <div class="nexus-drawer-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
          <span style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; opacity: 0.65;">Frequência Escolar</span>
          <span style="font-weight: 800; font-size: 0.95rem; color: ${corFreq};">${freqPct}%</span>
        </div>
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.4rem; text-align: center; font-size: 0.78rem;">
          <div style="padding: 0.35rem; border-radius: 6px; background: rgba(22, 163, 74, 0.12); color: #16a34a;"><strong>${presencas}</strong><br>Presenças</div>
          <div style="padding: 0.35rem; border-radius: 6px; background: rgba(220, 38, 38, 0.12); color: #dc2626;"><strong>${faltas}</strong><br>Faltas</div>
          <div style="padding: 0.35rem; border-radius: 6px; background: rgba(37, 99, 235, 0.12); color: #2563eb;"><strong>${justificadas}</strong><br>Justif.</div>
          <div style="padding: 0.35rem; border-radius: 6px; background: rgba(217, 119, 6, 0.12); color: #d97706;"><strong>${atrasos}</strong><br>Atrasos</div>
        </div>

        ${ultimasFaltas.length ? `
          <div style="margin-top: 0.65rem; padding-top: 0.55rem; border-top: 1px dashed var(--border-color, #cbd5e1); font-size: 0.8rem;">
            <div style="font-weight: 600; margin-bottom: 0.3rem; opacity: 0.8;">Últimas ausências / atrasos:</div>
            ${ultimasFaltas.map(f => `
              <div style="display: flex; justify-content: space-between; padding: 0.15rem 0;">
                <span>${formatarDataBR(f.data)} · <strong>${escapeHTML(f.status)}</strong></span>
                <span style="opacity: 0.75; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHTML(f.justificativa || '-')}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div class="nexus-drawer-card" style="margin-bottom: 0;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.45rem;">
          <span style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; opacity: 0.65;">Ocorrências Recentes (${ocorrencias.length})</span>
        </div>
        ${ocorrencias.length ? ocorrencias.slice(0, 3).map(o => `
          <div style="padding: 0.45rem 0; border-bottom: 1px solid var(--border-color, #e2e8f0); font-size: 0.82rem;">
            <div style="display: flex; justify-content: space-between; font-weight: 600;">
              <span>${escapeHTML(o.tipo || 'Ocorrência')} (${escapeHTML(o.gravidade || '-')})</span>
              <span style="opacity: 0.7; font-weight: 400;">${formatarDataBR(o.data_ocorrencia)}</span>
            </div>
            <div style="opacity: 0.85; margin-top: 0.15rem; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
              ${escapeHTML(o.descricao || 'Sem descrição.')}
            </div>
          </div>
        `).join('') : '<div style="font-size: 0.82rem; opacity: 0.7;">Nenhuma ocorrência registrada para este estudante.</div>'}
      </div>
    `;

    rodape.innerHTML = `
      <a href="#ficha-aluno?mat=${encodeURIComponent(mat)}" onclick="AlunoDrawer.fechar()" class="btn btn-primary" style="flex: 1; text-align: center; text-decoration: none; font-size: 0.85rem;">
        📄 Abrir Ficha Completa
      </a>
      <button type="button" onclick="AlunoDrawer.fechar()" class="btn btn-secondary" style="font-size: 0.85rem;">
        Fechar
      </button>
    `;
  }

  function fechar() {
    document.getElementById('nexus-drawer-backdrop')?.classList.remove('aberto');
    document.getElementById('nexus-aluno-drawer')?.classList.remove('aberto');
  }

  return { init, abrir, fechar };
})();
