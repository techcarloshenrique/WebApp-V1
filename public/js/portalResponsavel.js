window.PortalResponsavel = window.PortalResponsavel || (() => {
  // Utilize a mesma URL da API configurada no erp.js / validacao.html
  const PUBLIC_API_URL = typeof API_URL !== 'undefined'
    ? API_URL
    : 'https://script.google.com/macros/s/AKfycbz2QQ82wpa_9YwVjHn_SXc5KoR024L7dIgv7dAWYQCuflY0AtIU2Q4tfXr7lH0EbiVkRQ/exec';

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function aplicarMascaraCPF(input) {
    if (!input) return;
    input.addEventListener('input', () => {
      let v = input.value.replace(/\D/g, '').slice(0, 11);
      v = v.replace(/(\d{3})(\d)/, '$1.$2');
      v = v.replace(/(\d{3})(\d)/, '$1.$2');
      v = v.replace(/(\d{3})(\d{1,2})$/, '$1-$2');
      input.value = v;
    });
  }

  function exibirErro(msg) {
    const box = document.getElementById('box-erro');
    const resSection = document.getElementById('resultado-portal');
    if (resSection) resSection.style.display = 'none';
    if (box) {
      box.textContent = msg;
      box.style.display = 'block';
    }
  }

  function limparErro() {
    const box = document.getElementById('box-erro');
    if (box) {
      box.textContent = '';
      box.style.display = 'none';
    }
  }

  function renderizarResultado(dados) {
    limparErro();
    const sec = document.getElementById('resultado-portal');
    if (!sec) return;

    document.getElementById('res-escola').textContent = dados.escola?.nome || 'Instituição de Ensino';
    document.getElementById('res-aluno-nome').textContent = dados.estudante?.nome || '-';
    document.getElementById('res-aluno-detalhes').textContent =
      `Matrícula: ${dados.estudante?.matricula} • ${dados.estudante?.serie} - Turma ${dados.estudante?.turma} (${dados.estudante?.turno})`;

    const freq = dados.frequencia || {};
    const pct = Number(freq.percentual ?? 100);
    const freqEl = document.getElementById('kpi-freq');
    freqEl.textContent = `${pct}%`;
    freqEl.style.color = pct >= 75 ? 'var(--success)' : 'var(--danger)';

    document.getElementById('kpi-presencas').textContent = freq.presencas ?? 0;
    document.getElementById('kpi-faltas').textContent = freq.faltas ?? 0;
    document.getElementById('kpi-status').textContent = dados.estudante?.status || 'ATIVO';
    document.getElementById('res-timestamp').textContent = `Consultado em: ${dados.consultado_em || ''}`;

    const tbody = document.getElementById('tbody-boletim');
    const notas = Array.isArray(dados.boletim) ? dados.boletim : [];
    if (notas.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; color:var(--muted); padding:18px;">
            Nenhuma avaliação lançada no boletim para o período atual.
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = notas.map((n) => `
        <tr>
          <td><strong>${escapeHTML(n.disciplina)}</strong></td>
          <td>${escapeHTML(n.b1)}</td>
          <td>${escapeHTML(n.b2)}</td>
          <td>${escapeHTML(n.b3)}</td>
          <td>${escapeHTML(n.b4)}</td>
          <td><strong>${escapeHTML(n.media)}</strong></td>
          <td><span class="pill ok">${escapeHTML(n.situacao)}</span></td>
        </tr>
      `).join('');
    }

    const acompEl = document.getElementById('lista-acompanhamentos');
    const listaAcomp = Array.isArray(dados.acompanhamentos) ? dados.acompanhamentos : [];
    if (listaAcomp.length === 0) {
      acompEl.textContent = 'Nenhum registro pedagógico recente para exibir.';
    } else {
      acompEl.innerHTML = listaAcomp.map((a) => `
        <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; gap:10px;">
          <span><strong>${escapeHTML(a.tipo)}:</strong> ${escapeHTML(a.categoria)}</span>
          <span style="white-space:nowrap;">${escapeHTML(a.data)}</span>
        </div>
      `).join('');
    }

    sec.style.display = 'block';
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function consultar(event) {
    event.preventDefault();
    limparErro();

    const cpf = document.getElementById('resp-cpf')?.value || '';
    const dataNasc = document.getElementById('resp-nasc')?.value || '';
    const codigo = document.getElementById('resp-codigo')?.value || '';
    const btn = document.getElementById('btn-consultar');

    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Consultando...';
    }

    try {
      const url = new URL(PUBLIC_API_URL);
      url.searchParams.append('recurso', 'consulta_portal_responsavel');
      url.searchParams.append('cpf', cpf);
      url.searchParams.append('data_nascimento', dataNasc);
      url.searchParams.append('codigo', codigo);

      const resp = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
      const json = await resp.json();

      if (json && json.success) {
        renderizarResultado(json);
      } else {
        exibirErro(json?.error || 'Não foi possível localizar os dados com as informações fornecidas.');
      }
    } catch (err) {
      exibirErro('Falha de comunicação com o servidor escolar. Tente novamente em instantes.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🔍 Consultar Situação Escolar';
      }
    }
  }

  function init() {
    const inputCpf = document.getElementById('resp-cpf');
    aplicarMascaraCPF(inputCpf);

    document.getElementById('form-consulta-responsavel')?.addEventListener('submit', consultar);
    document.getElementById('btn-limpar')?.addEventListener('click', () => {
      document.getElementById('form-consulta-responsavel')?.reset();
      limparErro();
      const sec = document.getElementById('resultado-portal');
      if (sec) sec.style.display = 'none';
    });

    // Suporte a preenchimento automático via URL (?codigo=2026001) para QR Code no carnê/carteirinha
    const params = new URLSearchParams(window.location.search);
    const codUrl = params.get('codigo') || params.get('mat');
    if (codUrl) {
      const inputCod = document.getElementById('resp-codigo');
      if (inputCod) inputCod.value = codUrl.toUpperCase();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { init, consultar };
})();
