function(properties, context) {
  return (async function() {
    const tableName = properties.table_name;
    const matchColumn = properties.match_column;
    const matchValue = properties.match_value;
    const dataJson = properties.data_json;

    const apiKeyInput = properties.api_key_input;
    const accessTokenInput = properties.access_token;

    const returnRow = properties.return_row === true;

    function isBlank(value) {
      return value === undefined || value === null || String(value).trim() === "";
    }

    function fail(errorType, message, status) {
      return {
        success: false,
        error: true,
        status: status || 0,
        message: message,
        data: "",
        error_type: errorType
      };
    }

    function success(status, data) {
      return {
        success: true,
        error: false,
        status: status || 200,
        message: "Registro atualizado com sucesso.",
        data: data || "",
        error_type: ""
      };
    }

    function firstPresent(values) {
      for (let i = 0; i < values.length; i++) {
        if (!isBlank(values[i])) {
          return String(values[i]).trim();
        }
      }

      return "";
    }

    function getPluginKey(names) {
      for (let i = 0; i < names.length; i++) {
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
      const token = normalizeAuthToken(value);
      const parts = token.split(".");

      return (
        parts.length === 3 &&
        !isBlank(parts[0]) &&
        !isBlank(parts[1]) &&
        !isBlank(parts[2])
      );
    }

    function decodeJwtPayload(value) {
      const token = normalizeAuthToken(value);
      const parts = token.split(".");

      if (parts.length !== 3) return {};

      try {
        let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");

        while (base64.length % 4) {
          base64 += "=";
        }

        return JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
      } catch (error) {
        return {};
      }
    }

    function getJwtRole(value) {
      const payload = decodeJwtPayload(value);
      return payload.role || "";
    }

    function validateIdentifier(name) {
      return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(String(name || "").trim());
    }

    function escapeControlCharsInJsonStrings(jsonText) {
      let result = "";
      let inString = false;
      let escaped = false;
      const text = String(jsonText);

      function nextNonWhitespaceChar(startIndex) {
        for (let j = startIndex; j < text.length; j++) {
          const nextChar = text.charAt(j);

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

      for (let i = 0; i < text.length; i++) {
        const char = text.charAt(i);
        const code = char.charCodeAt(0);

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

          const nextChar = nextNonWhitespaceChar(i + 1);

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
        const obj = {};

        Object.keys(value).forEach(function(key) {
          obj[key] = normalizeBubbleValue(value[key]);
        });

        return obj;
      }

      if (typeof value === "string") {
        const trimmed = value.trim();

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

    function getJsonErrorDetails(jsonText, error) {
      const message = error.message || String(error);
      const positionMatch = message.match(/position\s+(\d+)/i);
      const position = positionMatch ? Number(positionMatch[1]) : null;

      if (position === null || isNaN(position)) {
        return message;
      }

      const before = jsonText.slice(0, position);
      const line = before.split("\n").length;
      const lastLineBreak = before.lastIndexOf("\n");
      const column = position - lastLineBreak;

      return message + " | linha: " + line + ", coluna: " + column;
    }

    function getSupabaseErrorType(status, parsedError) {
      if (parsedError && parsedError.code === "42501") return "rls_or_permission_error";
      if (status === 400) return "table_or_payload_error";
      if (status === 401) return "auth_error";
      if (status === 403) return "rls_or_permission_error";
      if (status === 404) return "table_not_found";
      if (parsedError && parsedError.code) return "supabase_" + parsedError.code;

      return "supabase_error";
    }

    function getSupabaseErrorMessage(responseText) {
      if (!responseText) return "Erro desconhecido retornado pelo Supabase.";

      try {
        const parsedError = JSON.parse(responseText);
        const parts = [];

        if (parsedError.message) parts.push("mensagem: " + parsedError.message);
        if (parsedError.details) parts.push("detalhes: " + parsedError.details);
        if (parsedError.hint) parts.push("dica: " + parsedError.hint);
        if (parsedError.code) parts.push("codigo: " + parsedError.code);

        return parts.length ? parts.join(" | ") : responseText;
      } catch (error) {
        return responseText;
      }
    }

    if (isBlank(tableName)) {
      return fail("plugin_input", "Informe o nome da tabela.", 400);
    }

    if (!validateIdentifier(tableName)) {
      return fail(
        "table_name_invalid",
        "Nome da tabela inválido. Use apenas letras, números e underline.",
        400
      );
    }

    if (isBlank(matchColumn)) {
      return fail("plugin_input", "Informe a coluna de busca.", 400);
    }

    if (!validateIdentifier(matchColumn)) {
      return fail(
        "match_column_invalid",
        "Coluna de busca inválida. Use apenas letras, números e underline.",
        400
      );
    }

    if (isBlank(matchValue)) {
      return fail("plugin_input", "Informe o valor de busca.", 400);
    }

    if (isBlank(dataJson)) {
      return fail("plugin_input", "Informe os dados em JSON.", 400);
    }

    let rowData;

    try {
      rowData = JSON.parse(escapeControlCharsInJsonStrings(dataJson));
    } catch (error) {
      return fail(
        "json_syntax",
        "JSON inválido: " + getJsonErrorDetails(dataJson, error),
        400
      );
    }

    if (!rowData || typeof rowData !== "object" || Array.isArray(rowData)) {
      return fail(
        "json_format",
        "O JSON precisa ser um objeto válido. Exemplo: {\"nome\":\"Joao\"}",
        400
      );
    }

    rowData = normalizeBubbleValue(rowData);

    const projectId = getPluginKey([
      "Project ID",
      "Project ID - dev.",
      "project_id",
      "Supabase Project ID",
      "supabase_project_id"
    ]);

    const pluginApiKey = getPluginKey([
      "Service Role Key",
      "Service Role Key - dev.",
      "service_role_key",
      "Supabase Service Role Key",
      "supabase_service_role_key",
      "Anon Public Key",
      "Anon Public Key - dev.",
      "anon_public_key",
      "Anon Key",
      "anon_key",
      "Supabase Anon Public Key"
    ]);

    const apiKey = normalizeAuthToken(
      firstPresent([
        apiKeyInput,
        pluginApiKey
      ])
    );

    const accessToken = normalizeAuthToken(accessTokenInput);

    if (isBlank(projectId)) {
      return fail(
        "plugin_key",
        "Project ID não configurado nas Additional Keys do plugin.",
        400
      );
    }

    if (isBlank(apiKey)) {
      return fail(
        "plugin_key",
        "API Key não informada. Use anon key ou service_role key no api_key_input ou nas Additional Keys.",
        400
      );
    }

    if (!isJwt(apiKey)) {
      return fail(
        "api_key_invalid",
        "API Key inválida. Use uma anon key ou service_role key válida do Supabase.",
        401
      );
    }

    const apiKeyRole = getJwtRole(apiKey);

    if (apiKeyRole !== "anon" && apiKeyRole !== "service_role") {
      return fail(
        "api_key_role_invalid",
        "A API Key precisa ser anon ou service_role.",
        403
      );
    }

    let bearerToken = "";
    let authMode = "";

    if (!isBlank(accessToken)) {
      if (!isJwt(accessToken)) {
        return fail(
          "access_token_invalid",
          "Access Token informado não é um JWT válido.",
          401
        );
      }

      const accessTokenRole = getJwtRole(accessToken);

      if (accessTokenRole !== "authenticated") {
        return fail(
          "access_token_role_invalid",
          "O Access Token precisa ser de usuário autenticado. Para modo admin, deixe access_token vazio e use service_role no api_key_input.",
          403
        );
      }

      bearerToken = accessToken;
      authMode = "authenticated_user";
    } else {
      if (apiKeyRole !== "service_role") {
        return fail(
          "auth_token_missing",
          "Access Token não informado. Para operar como usuário, envie o access_token vindo do loader. Para operar como admin, use service_role no api_key_input.",
          401
        );
      }

      bearerToken = apiKey;
      authMode = "service_role";
    }

    const params = new URLSearchParams();
    params.set(String(matchColumn).trim(), "eq." + String(matchValue));

    const url =
      "https://" +
      projectId +
      ".supabase.co/rest/v1/" +
      encodeURIComponent(String(tableName).trim()) +
      "?" +
      params.toString();

    let response;
    let responseText = "";

    try {
      response = await fetch(url, {
        method: "PATCH",
        headers: {
          "apikey": apiKey,
          "Authorization": "Bearer " + bearerToken,
          "Content-Type": "application/json",
          "Prefer": returnRow ? "return=representation" : "return=minimal"
        },
        body: JSON.stringify(rowData)
      });

      responseText = await response.text();
    } catch (error) {
      return fail(
        "network_or_fetch",
        "Erro ao conectar com o Supabase: " + (error.message || String(error)),
        0
      );
    }

    if (!response.ok) {
      let parsedError = null;

      try {
        parsedError = responseText ? JSON.parse(responseText) : null;
      } catch (error) {
        parsedError = null;
      }

      const errorType = getSupabaseErrorType(response.status, parsedError);
      const errorMessage = getSupabaseErrorMessage(responseText);

      return fail(
        errorType,
        "Erro Supabase " +
          response.status +
          " ao atualizar em '" +
          tableName +
          "': " +
          errorMessage,
        response.status
      );
    }

    return success(
      response.status,
      JSON.stringify({
        auth_mode: authMode,
        result: returnRow && responseText ? JSON.parse(responseText) : null
      })
    );
  })();
}