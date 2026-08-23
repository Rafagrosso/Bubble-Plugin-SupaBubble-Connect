function(properties, context) {
  return (async function() {
    var tableName = properties.table_name;
    var dataJson = properties.data_json;
    var showErrorAlert = properties.show_error_alert === true;

    var SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

    function isBlank(value) {
      return value === undefined || value === null || String(value).trim() === "";
    }

    function cleanText(value) {
      if (value === undefined || value === null) return "";
      return String(value).replace(/\u00A0/g, " ").trim();
    }

    function fail(message) {
      console.error(message);

      if (showErrorAlert && typeof alert === "function") {
        alert(message);
      }

      return null;
    }

    function getPluginKey(names) {
      for (var i = 0; i < names.length; i++) {
        if (context.keys && !isBlank(context.keys[names[i]])) {
          return cleanText(context.keys[names[i]]);
        }
      }

      return "";
    }

    function normalizeAuthToken(value) {
      if (isBlank(value)) return "";
      return cleanText(value).replace(/^Bearer\s+/i, "").trim();
    }

    function isJwt(value) {
      var token = normalizeAuthToken(value);
      var parts = token.split(".");

      return parts.length === 3 && parts[0] && parts[1] && parts[2];
    }

    function decodeJwtPayload(value) {
      var token = normalizeAuthToken(value);
      var parts = token.split(".");

      if (parts.length !== 3) return {};

      try {
        var base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");

        while (base64.length % 4) {
          base64 += "=";
        }

        return JSON.parse(decodeURIComponent(escape(atob(base64))));
      } catch (error) {
        return {};
      }
    }

    function getJwtRole(value) {
      var payload = decodeJwtPayload(value);
      return payload.role || "";
    }

    function loadScript(src) {
      return new Promise(function(resolve, reject) {
        if (window.supabase) {
          resolve();
          return;
        }

        var existingScript = document.querySelector('script[src="' + src + '"]');

        if (existingScript) {
          existingScript.onload = resolve;
          existingScript.onerror = reject;
          return;
        }

        var script = document.createElement("script");
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }

    async function initSupabase(projectId, anonKey) {
      if (!window.APP) window.APP = {};
      if (!window.SUPABUBBLE_CONNECT) window.SUPABUBBLE_CONNECT = {};

      if (window.APP.supabase) {
        window.SUPABUBBLE_CONNECT.supabase = window.APP.supabase;
        return window.APP.supabase;
      }

      await loadScript(SUPABASE_CDN);

      if (!window.supabase || !window.supabase.createClient) {
        throw new Error("Biblioteca Supabase não carregada.");
      }

      var client = window.supabase.createClient(
        "https://" + projectId + ".supabase.co",
        anonKey,
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );

      window.APP.supabase = client;
      window.SUPABUBBLE_CONNECT.supabase = client;

      return client;
    }

    function validateTableName(name) {
      return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(cleanText(name));
    }

    function normalizeBubbleValue(value) {
      if (Array.isArray(value)) {
        return value.map(function(item) {
          return normalizeBubbleValue(item);
        });
      }

      if (value && typeof value === "object") {
        var obj = {};

        Object.keys(value).forEach(function(key) {
          obj[key] = normalizeBubbleValue(value[key]);
        });

        return obj;
      }

      if (typeof value === "string") {
        var trimmed = value.trim();

        if (trimmed === "null") return null;
        if (trimmed === "[]") return [];

        if (
          (trimmed.charAt(0) === "{" && trimmed.charAt(trimmed.length - 1) === "}") ||
          (trimmed.charAt(0) === "[" && trimmed.charAt(trimmed.length - 1) === "]")
        ) {
          try {
            return normalizeBubbleValue(JSON.parse(trimmed));
          } catch (error) {
            return value;
          }
        }
      }

      return value;
    }

    function getErrorMessage(error) {
      if (!error) return "Erro desconhecido retornado pelo Supabase.";

      var parts = [];

      if (error.message) parts.push("mensagem: " + error.message);
      if (error.details) parts.push("detalhes: " + error.details);
      if (error.hint) parts.push("dica: " + error.hint);
      if (error.code) parts.push("codigo: " + error.code);

      return parts.length ? parts.join(" | ") : String(error);
    }

    if (typeof window === "undefined") {
      return fail("Esta action precisa rodar no client-side.");
    }

    tableName = cleanText(tableName);

    if (!tableName) {
      return fail("Informe o nome da tabela.");
    }

    if (!validateTableName(tableName)) {
      return fail("Nome da tabela inválido. Use apenas letras, números e underline.");
    }

    if (isBlank(dataJson)) {
      return fail("Informe os dados em JSON.");
    }

    var rowData;

    try {
      rowData = JSON.parse(String(dataJson).replace(/\u00A0/g, " "));
    } catch (error) {
      return fail("JSON inválido: " + (error.message || String(error)));
    }

    if (!rowData || typeof rowData !== "object" || Array.isArray(rowData)) {
      return fail("O JSON precisa ser um objeto. Exemplo: {\"nome\":\"Joao\"}");
    }

    rowData = normalizeBubbleValue(rowData);

    var projectId = getPluginKey([
      "Project ID",
      "Project ID - dev.",
      "project_id",
      "Supabase Project ID",
      "supabase_project_id"
    ]);

    var anonKey = normalizeAuthToken(
      getPluginKey([
        "Anon Public Key",
        "Anon Public Key - dev.",
        "anon_public_key",
        "Anon Key",
        "anon_key",
        "Supabase Anon Public Key",
        "supabase_anon_public_key"
      ])
    );

    if (!projectId) {
      return fail("Project ID não configurado nas Additional Keys do plugin.");
    }

    if (!anonKey) {
      return fail("Anon Public Key não configurada nas Additional Keys do plugin.");
    }

    if (!isJwt(anonKey)) {
      return fail("Anon Public Key inválida. Ela precisa ser um JWT válido.");
    }

    if (getJwtRole(anonKey) === "service_role") {
      return fail("Nunca use service_role em action client-side. Configure apenas a Anon Public Key.");
    }

    var supabaseClient;

    try {
      supabaseClient = await initSupabase(projectId, anonKey);
    } catch (error) {
      return fail("Erro ao carregar Supabase: " + (error.message || String(error)));
    }

    var sessionResponse;

    try {
      sessionResponse = await supabaseClient.auth.getSession();
    } catch (error) {
      return fail("Erro ao obter sessão do usuário: " + (error.message || String(error)));
    }

    var session =
      sessionResponse &&
      sessionResponse.data &&
      sessionResponse.data.session
        ? sessionResponse.data.session
        : null;

    var accessToken =
      session && session.access_token
        ? normalizeAuthToken(session.access_token)
        : "";

    if (!accessToken || !isJwt(accessToken)) {
      return fail("Usuário sem sessão ativa. Faça login antes de executar o insert.");
    }

    var accessPayload = decodeJwtPayload(accessToken);

    if (accessPayload.role !== "authenticated") {
      return fail("Token inválido. O usuário precisa estar autenticado.");
    }

    var result;

    try {
      result = await supabaseClient
        .from(tableName)
        .insert(rowData);
    } catch (error) {
      return fail("Erro ao inserir no Supabase: " + (error.message || String(error)));
    }

    if (result && result.error) {
      return fail(
        "Erro Supabase ao inserir em '" +
          tableName +
          "': " +
          getErrorMessage(result.error)
      );
    }

    return null;
  })();
}