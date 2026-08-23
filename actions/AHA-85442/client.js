function(properties, context) {
  return (async function() {
    var tableName = properties.table_name;
    var dataJson = properties.data_json;
    var matchColumn = properties.match_column;
    var matchValue = properties.match_value;
    var showErrorAlert = properties.show_error_alert === true;

    var SUPABASE_CDN =
      "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

    function isBlank(value) {
      return value === undefined || value === null || String(value).trim() === "";
    }

    function cleanText(value) {
      if (value === undefined || value === null) return value;

      return String(value)
        .replace(/\u00A0/g, " ")
        .trim();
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
          return String(context.keys[names[i]]).trim();
        }
      }

      return "";
    }

    function normalizeAuthToken(value) {
      if (isBlank(value)) return "";
      return String(value).trim().replace(/^Bearer\s+/i, "").trim();
    }

    function isJwt(value) {
      var token = normalizeAuthToken(value);
      var parts = token.split(".");

      return (
        parts.length === 3 &&
        !isBlank(parts[0]) &&
        !isBlank(parts[1]) &&
        !isBlank(parts[2])
      );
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

    function validateName(name) {
      return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(String(name || "").trim());
    }

    function escapeControlCharsInJsonStrings(jsonText) {
      var result = "";
      var inString = false;
      var escaped = false;
      var text = String(jsonText);

      function nextNonWhitespaceChar(startIndex) {
        for (var j = startIndex; j < text.length; j++) {
          var nextChar = text.charAt(j);

          if (
            nextChar !== " " &&
            nextChar !== "\n" &&
            nextChar !== "\r" &&
            nextChar !== "\t"
          ) {
            return nextChar;
          }
        }

        return "";
      }

      for (var i = 0; i < text.length; i++) {
        var char = text.charAt(i);
        var code = char.charCodeAt(0);

        if (escaped) {
          result += char;
          escaped = false;
          continue;
        }

        if (char === "\\") {
          result += char;
          escaped = true;
          continue;
        }

        if (char === "\"") {
          if (!inString) {
            inString = true;
            result += char;
            continue;
          }

          var nextChar = nextNonWhitespaceChar(i + 1);

          if (
            nextChar === ":" ||
            nextChar === "," ||
            nextChar === "}" ||
            nextChar === "]" ||
            nextChar === ""
          ) {
            inString = false;
            result += char;
          } else {
            result += "\\\"";
          }

          continue;
        }

        if (inString && code >= 0 && code <= 31) {
          if (char === "\b") result += "\\b";
          else if (char === "\f") result += "\\f";
          else if (char === "\n") result += "\\n";
          else if (char === "\r") result += "\\r";
          else if (char === "\t") result += "\\t";
          else result += " ";
          continue;
        }

        result += char;
      }

      return result;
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
          (trimmed.charAt(0) === "[" && trimmed.charAt(trimmed.length - 1) === "]") ||
          (trimmed.charAt(0) === "{" && trimmed.charAt(trimmed.length - 1) === "}")
        ) {
          try {
            return normalizeBubbleValue(
              JSON.parse(escapeControlCharsInJsonStrings(trimmed))
            );
          } catch (error) {
            return value;
          }
        }
      }

      return value;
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

      var supabaseUrl = "https://" + projectId + ".supabase.co";

      var client = window.supabase.createClient(supabaseUrl, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });

      window.APP.supabase = client;
      window.SUPABUBBLE_CONNECT.supabase = client;

      return client;
    }

    function getSupabaseErrorMessage(responseText) {
      if (!responseText) {
        return "Erro desconhecido retornado pelo Supabase.";
      }

      try {
        var parsedError = JSON.parse(responseText);
        var parts = [];

        if (parsedError.message) parts.push("mensagem: " + parsedError.message);
        if (parsedError.details) parts.push("detalhes: " + parsedError.details);
        if (parsedError.hint) parts.push("dica: " + parsedError.hint);
        if (parsedError.code) parts.push("codigo: " + parsedError.code);

        return parts.length ? parts.join(" | ") : responseText;
      } catch (error) {
        return responseText;
      }
    }

    if (typeof window === "undefined") {
      return fail("Esta action precisa rodar no client-side.");
    }

    tableName = cleanText(tableName);
    dataJson = dataJson ? String(dataJson).replace(/\u00A0/g, " ") : dataJson;
    matchColumn = cleanText(matchColumn);
    matchValue = cleanText(matchValue);

    if (isBlank(tableName)) {
      return fail("Informe o nome da tabela.");
    }

    if (!validateName(tableName)) {
      return fail("Nome da tabela inválido. Use apenas letras, números e underline.");
    }

    if (isBlank(dataJson)) {
      return fail("Informe os dados em JSON.");
    }

    if (isBlank(matchColumn)) {
      return fail("Informe a coluna de referência.");
    }

    if (!validateName(matchColumn)) {
      return fail("Nome da coluna de referência inválido.");
    }

    if (isBlank(matchValue)) {
      return fail("Informe o valor de referência.");
    }

    var rowData;

    try {
      rowData = JSON.parse(escapeControlCharsInJsonStrings(dataJson));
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

    var anonRole = getJwtRole(anonKey);

    if (anonRole === "service_role") {
      return fail(
        "Nunca use service_role em action client-side. Configure apenas a Anon Public Key."
      );
    }

    var supabaseClient;

    try {
      supabaseClient = await initSupabase(projectId, anonKey);
    } catch (error) {
      return fail(
        "Erro ao carregar/inicializar Supabase: " +
          (error.message || String(error))
      );
    }

    var sessionResponse;

    try {
      sessionResponse = await supabaseClient.auth.getSession();
    } catch (error) {
      return fail(
        "Erro ao obter sessão do usuário: " +
          (error.message || String(error))
      );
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
      return fail("Usuário sem sessão ativa. Faça login antes de executar o update.");
    }

    var accessPayload = decodeJwtPayload(accessToken);

    if (accessPayload.role !== "authenticated") {
      return fail("Token inválido. O usuário precisa estar autenticado.");
    }

    var url =
      "https://" +
      projectId +
      ".supabase.co/rest/v1/" +
      encodeURIComponent(tableName) +
      "?" +
      encodeURIComponent(matchColumn) +
      "=eq." +
      encodeURIComponent(matchValue);

    var response;
    var responseText = "";

    try {
      response = await fetch(url, {
        method: "PATCH",
        headers: {
          "apikey": anonKey,
          "Authorization": "Bearer " + accessToken,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify(rowData)
      });

      responseText = await response.text();
    } catch (error) {
      return fail(
        "Erro ao conectar com o Supabase: " +
          (error.message || String(error))
      );
    }

    if (!response.ok) {
      return fail(
        "Erro Supabase " +
          response.status +
          " ao atualizar em '" +
          tableName +
          "': " +
          getSupabaseErrorMessage(responseText)
      );
    }

    return null;
  })();
}