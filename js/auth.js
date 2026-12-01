/**
 * EduAcessível — Módulo de Autenticação
 * ======================================
 * Camada de integração entre a interface de login e o serviço de autenticação.
 *
 * ⚠️ AVISO IMPORTANTE DE SEGURANÇA (MODO DEMONSTRAÇÃO MVP):
 *   As credenciais fixas definidas em `CREDENCIAIS_DEMO` abaixo existem
 *   EXCLUSIVAMENTE para apresentação e testes do MVP no Hack Brasil 2026,
 *   permitindo demonstrar o fluxo completo de entrada sem banco de dados ativo.
 *
 *   Validação de credenciais no frontend NÃO é segura para produção, pois
 *   qualquer código enviado ao navegador pode ser inspecionado pelo cliente.
 *   Em produção:
 *     1. Remova `CREDENCIAIS_DEMO` e configure `CONFIG.API_URL` apontando para um
 *        backend seguro via HTTPS.
 *     2. Realize toda verificação de credenciais no servidor com senhas protegidas
 *        por hash forte (Argon2id ou bcrypt).
 *     3. Gerencie a sessão com cookies `HttpOnly; Secure; SameSite=Strict` ou JWT
 *        de curta duração.
 *
 *   Nenhuma senha é armazenada em `localStorage` ou `sessionStorage` em hipótese alguma.
 */

window.EA = window.EA || {};

EA.Auth = (function () {
  'use strict';

  // ─── Configuração ────────────────────────────────────────────────────────────
  const CONFIG = {
    // Quando o backend real estiver disponível, defina a URL do endpoint POST
    // (ex.: 'https://api.eduacessivel.com.br/auth/login').
    API_URL: null,

    // Tempo máximo de espera pela API (ms)
    TIMEOUT_MS: 10000,

    // Chaves de armazenamento no navegador (NUNCA armazenar senhas)
    STORAGE_EMAIL_KEY: 'ea_lembrar_email',
    SESSION_DEMO_KEY: 'ea_sessao_demo',
  };

  /**
   * ⚠️ CREDENCIAIS PROVISÓRIAS APENAS PARA DEMONSTRAÇÃO DO MVP
   * Não utilizar dados pessoais reais nem manter esta abordagem em produção.
   */
  const CREDENCIAIS_DEMO = Object.freeze({
    EMAIL: 'demo@eduacessivel.com',
    SENHA: 'EduAcessivel2026!',
  });

  // ─── Estado interno ───────────────────────────────────────────────────────────
  let _isLoading = false;

  // ─── Validação ────────────────────────────────────────────────────────────────
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function validarEmail(email) {
    if (!email || email.trim() === '') return 'Informe seu e-mail.';
    if (!EMAIL_REGEX.test(email.trim())) return 'E-mail inválido. Verifique e tente novamente.';
    return null;
  }

  function validarSenha(senha) {
    if (!senha || senha.trim() === '') return 'Informe sua senha.';
    if (senha.length < 6) return 'A senha deve ter pelo menos 6 caracteres.';
    return null;
  }

  // ─── Autenticação (API real ou validação provisória de demonstração) ──────────
  /**
   * Valida as credenciais via API (se `CONFIG.API_URL` estiver definida) ou
   * compara com as credenciais provisórias de demonstração do MVP.
   * @param {string} email
   * @param {string} senha
   * @param {string} perfil - 'estudante' | 'professor'
   * @returns {Promise<{demo?: boolean, destino: string, usuario: object}>}
   */
  async function _chamarAPI(email, senha, perfil) {
    const emailLimpo = email.trim().toLowerCase();
    const destinoDemo = perfil === 'professor' ? 'index.html#professor' : 'index.html#demo';

    if (!CONFIG.API_URL) {
      // Simula latência realista de rede para feedback visual de carregamento
      await new Promise(r => setTimeout(r, 650));

      // ⚠️ Verificação provisória exclusivamente para demonstração do MVP
      const emailCorreto = emailLimpo === CREDENCIAIS_DEMO.EMAIL;
      const senhaCorreta = senha === CREDENCIAIS_DEMO.SENHA;

      if (!emailCorreto || !senhaCorreta) {
        throw new Error('E-mail ou senha incorretos. Verifique os dados e tente novamente.');
      }

      return {
        demo: true,
        destino: destinoDemo,
        usuario: {
          nome: perfil === 'professor' ? 'Docente (Demonstração)' : 'Estudante (Demonstração)',
          email: CREDENCIAIS_DEMO.EMAIL,
          perfil,
        },
      };
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CONFIG.TIMEOUT_MS);

    try {
      const resp = await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailLimpo, senha, perfil }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      if (!resp.ok) {
        const corpo = await resp.json().catch(() => ({}));
        const msg = corpo.mensagem || corpo.message || '';
        if (resp.status === 401) throw new Error('E-mail ou senha incorretos. Verifique os dados e tente novamente.');
        if (resp.status === 429) throw new Error('Muitas tentativas. Aguarde alguns instantes e tente novamente.');
        throw new Error(msg || `Erro do servidor (${resp.status}). Tente novamente.`);
      }

      const dados = await resp.json();
      return Object.assign({ destino: destinoDemo }, dados);
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') throw new Error('O servidor demorou muito para responder. Verifique sua conexão.');
      throw err;
    }
  }

  // ─── "Lembrar de mim" (apenas e-mail, nunca senha) ───────────────────────────
  function salvarEmailLembrado(email) {
    try { localStorage.setItem(CONFIG.STORAGE_EMAIL_KEY, email); } catch (_) {}
  }

  function obterEmailLembrado() {
    try { return localStorage.getItem(CONFIG.STORAGE_EMAIL_KEY) || ''; } catch (_) { return ''; }
  }

  function limparEmailLembrado() {
    try { localStorage.removeItem(CONFIG.STORAGE_EMAIL_KEY); } catch (_) {}
  }

  // Registra apenas metadados públicos da sessão de demonstração (jamais a senha)
  function registrarSessaoDemo(usuario) {
    try {
      sessionStorage.setItem(CONFIG.SESSION_DEMO_KEY, JSON.stringify({
        autenticado: true,
        demo: true,
        perfil: usuario.perfil,
        email: usuario.email,
      }));
    } catch (_) {}
  }

  // ─── Fluxo principal de login ─────────────────────────────────────────────────
  /**
   * @param {object} params
   * @param {string} params.email
   * @param {string} params.senha
   * @param {string} params.perfil  - 'estudante' | 'professor'
   * @param {boolean} params.lembrar
   * @returns {Promise<{sucesso: boolean, dados?: object, erro?: string, campo?: string}>}
   */
  async function login({ email, senha, perfil = 'estudante', lembrar = false }) {
    if (_isLoading) return { sucesso: false, erro: 'Aguarde, processando...' };

    // Validação obrigatória antes de tentar autenticar
    const erroEmail = validarEmail(email);
    if (erroEmail) return { sucesso: false, erro: erroEmail, campo: 'email' };

    const erroSenha = validarSenha(senha);
    if (erroSenha) return { sucesso: false, erro: erroSenha, campo: 'senha' };

    _isLoading = true;

    try {
      const dados = await _chamarAPI(email, senha, perfil);

      // Gerencia preferência de lembrar apenas o e-mail (nunca a senha)
      if (lembrar) {
        salvarEmailLembrado(email.trim());
      } else {
        limparEmailLembrado();
      }

      if (dados && dados.usuario) {
        registrarSessaoDemo(dados.usuario);
      }

      return { sucesso: true, dados };
    } catch (err) {
      return { sucesso: false, erro: err.message || 'Não foi possível concluir o acesso. Tente novamente.' };
    } finally {
      _isLoading = false;
    }
  }

  // ─── API pública ──────────────────────────────────────────────────────────────
  return {
    login,
    validarEmail,
    validarSenha,
    obterEmailLembrado,
    get carregando() { return _isLoading; },
  };
})();
