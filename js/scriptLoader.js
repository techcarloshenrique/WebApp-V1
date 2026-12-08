window.ScriptLoader = window.ScriptLoader || (() => {
  'use strict';

  // Guarda Promises em andamento e scripts já concluídos (evita downloads duplicados)
  const cachePromises = new Map();
  const carregados = new Set();

  /**
   * Carrega um único arquivo JS sob demanda
   * @param {string} src Caminho do script (ex: '../js/ConfigAuditoriaTab.js')
   * @param {object} opcoes { versao?: string, timeoutMs?: number }
   * @returns {Promise<void>}
   */
  function carregar(src, opcoes = {}) {
    if (!src) return Promise.resolve();

    const chaveNormalizada = src.split('?')[0];
    if (carregados.has(chaveNormalizada)) {
      return Promise.resolve();
    }

    // Se já existe uma requisição em andamento para este script, reaproveita a mesma Promise
    if (cachePromises.has(chaveNormalizada)) {
      return cachePromises.get(chaveNormalizada);
    }

    const urlFinal = opcoes.versao
      ? `${src}${src.includes('?') ? '&' : '?'}v=${encodeURIComponent(opcoes.versao)}`
      : src;

    const promise = new Promise((resolve, reject) => {
      // Verifica se a tag <script> já existe estaticamente no DOM
      const existente = Array.from(document.scripts).find(
        (s) => s.src && s.src.includes(chaveNormalizada.replace(/^\.\.\//, ''))
      );
      if (existente && existente.dataset.loaded === 'true') {
        carregados.add(chaveNormalizada);
        cachePromises.delete(chaveNormalizada);
        return resolve();
      }

      const script = document.createElement('script');
      script.src = urlFinal;
      script.async = true;

      const timeoutMs = opcoes.timeoutMs || 15000;
      const timer = setTimeout(() => {
        cachePromises.delete(chaveNormalizada);
        script.remove();
        reject(new Error(`Tempo esgotado ao carregar o módulo: ${src}`));
      }, timeoutMs);

      script.onload = () => {
        clearTimeout(timer);
        script.dataset.loaded = 'true';
        carregados.add(chaveNormalizada);
        cachePromises.delete(chaveNormalizada);
        resolve();
      };

      script.onerror = () => {
        clearTimeout(timer);
        cachePromises.delete(chaveNormalizada);
        script.remove();
        reject(new Error(`Falha ao carregar o arquivo de script: ${src}`));
      };

      document.head.appendChild(script);
    });

    cachePromises.set(chaveNormalizada, promise);
    return promise;
  }

  /**
   * Carrega múltiplos scripts em sequência (quando um depende do outro)
   * @param {string[]} listaSrc
   * @param {object} opcoes
   */
  async function carregarSequencia(listaSrc = [], opcoes = {}) {
    for (const src of listaSrc) {
      await carregar(src, opcoes);
    }
  }

  /**
   * Carrega múltiplos scripts em paralelo (quando são independentes)
   * @param {string[]} listaSrc
   * @param {object} opcoes
   */
  function carregarParalelo(listaSrc = [], opcoes = {}) {
    return Promise.all(listaSrc.map((src) => carregar(src, opcoes)));
  }

  /**
   * Pré-carrega scripts em segundo plano quando o navegador estiver ocioso
   * @param {string[]} listaSrc
   * @param {object} opcoes
   */
  function preCarregarOcioso(listaSrc = [], opcoes = {}) {
    const executar = () => {
      listaSrc.forEach((src) => {
        carregar(src, opcoes).catch(() => {});
      });
    };

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(executar, { timeout: 3000 });
    } else {
      setTimeout(executar, 1500);
    }
  }

  function jaCarregado(src) {
    return carregados.has(String(src || '').split('?')[0]);
  }

  return {
    carregar,
    carregarSequencia,
    carregarParalelo,
    preCarregarOcioso,
    jaCarregado
  };
})();
