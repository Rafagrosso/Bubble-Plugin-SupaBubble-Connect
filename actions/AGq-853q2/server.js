function(properties, context) {
  return (async function() {
  const tableName = properties.table_name;
  const dataJson = properties.data_json;

  const projectIdInput = properties.project_id_input;
  const apiKeyInput = properties.api_key_input;
  const accessTokenInput = properties.access_token;

  const returnRow = properties.return_row === true;
  const showErrorAlert = properties.show_error_alert === true;

  function isBlank(value) {
    return value === undefined || value === null || String(value).trim() === "";
  }

  function firstPresent(values) {
    for (let i = 0; i < values.length; i += 1) {
      if (!isBlank(values[i])) {
        return String(values[i]).trim();
      }
    }

    return "";
  }

  function normalizeAuthToken(value) {
    if (isBlank(value)) {
      return "";
    }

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

    if (parts.length !== 3) {
      return {};
    }

    try {
      let base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");

      while (base64.length % 4) {
        base64 += "=";
      }

      if (typeof Buffer !== "undefined") {
        return JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
      }

      if (typeof atob === "function") {
        return JSON.parse(decodeURIComponent(escape(atob(base64))));
      }
    } catch (error) {
      return {};
    }

    return {};
  }

  function getJwtRole(value) {
    const payload = decodeJwtPayload(value);

    return payload.role || "";
  }

  function firstJwt(values) {
    for (let i = 0; i < values.length; i += 1) {
      if (isJwt(values[i])) {
        return normalizeAuthToken(values[i]);
      }
    }

    return "";
  }

  function getPluginKey(names) {
    for (let i = 0; i < names.length; i += 1) {
      if (context.keys && !isBlank(context.keys[names[i]])) {
        return String(context.keys[names[i]]).trim();
      }
    }

    return "";
  }

  async function getBrowserSessionAccessToken() {
    if (typeof window === "undefined") {
      return "";
    }

    const pluginAuth = window.__SUPABASE_AUTH_PLUGIN__ || {};
    const supabubble = window.SUPABUBBLE_CONNECT || {};

    const storedToken = firstPresent([
      pluginAuth.accessToken,
      pluginAuth.access_token,
      pluginAuth.session && pluginAuth.session.access_token,
      supabubble.accessToken,
      supabubble.access_token,
      supabubble.session && supabubble.session.access_token
    ]);

    if (storedToken) {
      return storedToken;
    }

    const supabaseClient = supabubble.supabase || (window.APP && window.APP.supabase);

    if (
      supabaseClient &&
      supabaseClient.auth &&
      typeof supabaseClient.auth.getSession === "function"
    ) {
      try {
        const response = await supabaseClient.auth.getSession();
        const session = response && response.data ? response.data.session : null;

        return session && session.access_token ? String(session.access_token).trim() : "";
      } catch (error) {
        return "";
      }
    }

    return "";
  }

  function getCurrentUserAccessToken() {
    const currentUser = context.currentUser;

    if (!currentUser || typeof currentUser.get !== "function") {
      return "";
    }

    return firstPresent([
      currentUser.get("access_token"),
      currentUser.get("Access Token"),
      currentUser.get("supabase_access_token"),
      currentUser.get("Supabase Access Token")
    ]);
  }

  function maybeAlertError(message) {
    if (!showErrorAlert) {
      return;
    }

    if (typeof alert === "function") {
      alert(message);
    }
  }

  function fail(errorType, message, status) {
    const alertMessage =
      "[" + errorType + "] " +
      message +
      (status ? " (status " + status + ")" : "");

    console.error(alertMessage);
    maybeAlertError(alertMessage);

    return {
      success: false,
      status: status || 0,
      data: "",
      error: message,
      error_type: errorType,
      alert_message: alertMessage,
      should_alert: showErrorAlert
    };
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

    const start = Math.max(0, position - 80);
    const end = Math.min(jsonText.length, position + 80);
    const near = jsonText
      .slice(start, end)
      .replace(/\n/g, "\\n");

    return (
      message +
      " | linha: " +
      line +
      ", coluna: " +
      column +
      " | perto de: " +
      near
    );
  }

  function escapeControlCharsInJsonStrings(jsonText) {
    let result = "";
    let inString = false;
    let escaped = false;
    const text = String(jsonText);

    function nextNonWhitespaceChar(startIndex) {
      for (let j = startIndex; j < text.length; j += 1) {
        const nextChar = text.charAt(j);

        if (nextChar !== " " && nextChar !== "\n" && nextChar !== "\r" && nextChar !== "\t") {
          return nextChar;
        }
      }

      return "";
    }

    for (let i = 0; i < text.length; i += 1) {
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

        if (nextChar === ":" || nextChar === "," || nextChar === "}" || nextChar === "]" || nextChar === "") {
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
      const normalizedObject = {};

      Object.keys(value).forEach(function(key) {
        normalizedObject[key] = normalizeBubbleValue(value[key]);
      });

      return normalizedObject;
    }

    if (typeof value === "string") {
      const trimmed = value.trim();

      if (trimmed === "null") {
        return null;
      }

      if (trimmed === "[]") {
        return [];
      }

      if (
        (trimmed.charAt(0) === "[" && trimmed.charAt(trimmed.length - 1) === "]") ||
        (trimmed.charAt(0) === "{" && trimmed.charAt(trimmed.length - 1) === "}")
      ) {
        try {
          return normalizeBubbleValue(JSON.parse(escapeControlCharsInJsonStrings(trimmed)));
        } catch (error) {
          return value;
        }
      }
    }

    return value;
  }

  function getSupabaseErrorType(status, parsedError) {
    if (parsedError && parsedError.code === "42501") {
      return "rls_or_permission_error";
    }

    if (status === 400) {
      return "table_or_payload_error";
    }

    if (status === 401) {
      return "auth_error";
    }

    if (status === 403) {
      return "rls_or_permission_error";
    }

    if (status === 404) {
      return "table_not_found";
    }

    if (parsedError && parsedError.code) {
      return "supabase_" + parsedError.code;
    }

    return "supabase_error";
  }

  function getSupabaseErrorMessage(responseText) {
    if (!responseText) {
      return "Erro desconhecido retornado pelo Supabase.";
    }

    try {
      const parsedError = JSON.parse(responseText);

      const parts = [];

      if (parsedError.message) {
        parts.push("mensagem: " + parsedError.message);
      }

      if (parsedError.details) {
        parts.push("detalhes: " + parsedError.details);
      }

      if (parsedError.hint) {
        parts.push("dica: " + parsedError.hint);
      }

      if (parsedError.code) {
        parts.push("codigo: " + parsedError.code);
      }

      return parts.length ? parts.join(" | ") : responseText;
    } catch (error) {
      return responseText;
    }
  }

  if (isBlank(tableName)) {
    return fail("plugin_input", "Informe o nome da tabela.", 400);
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
      "JSON invalido: " + getJsonErrorDetails(dataJson, error),
      400
    );
  }

  if (
    !rowData ||
    typeof rowData !== "object" ||
    Array.isArray(rowData)
  ) {
    return fail(
      "json_format",
      "O JSON precisa ser um objeto valido. Exemplo: {\"nome\":\"Joao\", \"lista\":[\"A\", \"B\"]}",
      400
    );
  }

  rowData = normalizeBubbleValue(rowData);

  const pluginProjectId = getPluginKey([
    "Project ID",
    "Project ID - dev.",
    "project_id",
    "Supabase Project ID",
    "supabase_project_id"
  ]);

  const pluginAnonKey = getPluginKey([
    "Anon Public Key",
    "Anon Public Key - dev.",
    "anon_public_key",
    "Anon Key",
    "anon_key",
    "Supabase Anon Public Key",
    "supabase_anon_public_key"
  ]);

  const projectId = firstPresent([projectIdInput, pluginProjectId]);
  const apiKey = normalizeAuthToken(firstPresent([apiKeyInput, pluginAnonKey]));
  const sessionAccessToken = await getBrowserSessionAccessToken();
  const currentUserAccessToken = getCurrentUserAccessToken();

  if (!projectId) {
    return fail(
      "plugin_key",
      "Project ID nao informado. Preencha o input project_id ou configure a key 'Project ID' nas additional keys do plugin.",
      400
    );
  }

  if (!apiKey) {
    return fail(
      "plugin_key",
      "API Key nao informada. Preencha o input api_key com anon/service_role ou configure a key 'Anon Public Key' nas additional keys do plugin.",
      400
    );
  }

  if (!isJwt(apiKey)) {
    return fail(
      "api_key_invalid",
      "API Key invalida. Use a anon key ou service_role key do Supabase. Ela precisa ser um JWT com 3 partes separadas por ponto.",
      401
    );
  }

  if (!isBlank(accessTokenInput) && !isJwt(accessTokenInput)) {
    return fail(
      "access_token_invalid",
      "Access Token informado nao e um JWT valido. Se nao quiser usar token de usuario, deixe esse input vazio para usar a API Key como fallback.",
      401
    );
  }

  const userBearerToken = firstJwt([
    accessTokenInput,
    sessionAccessToken,
    currentUserAccessToken
  ]);
  const apiKeyRole = getJwtRole(apiKey);
  const bearerToken = userBearerToken || (apiKeyRole === "service_role" ? apiKey : "");

  if (!bearerToken) {
    return fail(
      "auth_token",
      "Access Token nao encontrado. Passe no input access_token o output access_token do loader da pagina. Se quiser inserir sem token de usuario, use service_role no api_key_input.",
      401
    );
  }

  const url =
    "https://" +
    projectId +
    ".supabase.co/rest/v1/" +
    encodeURIComponent(tableName);

  let response;
  let responseText = "";

  try {
    response = await fetch(url, {
      method: "POST",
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
      "Erro Supabase " + response.status + " ao inserir em '" + tableName + "': " + errorMessage,
      response.status
    );
  }

  return {
    success: true,
    status: response.status,
    data: returnRow ? responseText : "",
    error: "",
    error_type: "",
    alert_message: "",
    should_alert: false
  };
  })();
}
