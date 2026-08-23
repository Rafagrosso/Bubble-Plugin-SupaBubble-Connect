async function(properties, context) {
  const tableName = properties.table_name;
  const matchColumn = properties.match_column;
  const matchValue = properties.match_value;

  const projectIdInput = properties.project_id_input;
  const apiKeyInput = properties.api_key_input;
  const accessTokenInput = properties.access_token;

  const returnRow = properties.return_row === true;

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

  function getPluginKey(names) {
    for (let i = 0; i < names.length; i += 1) {
      if (context.keys && !isBlank(context.keys[names[i]])) {
        return String(context.keys[names[i]]).trim();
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

  function fail(errorType, message, status) {
    console.error(errorType + ": " + message);

    return {
      success: false,
      status: status || 0,
      data: "",
      error: message,
      error_type: errorType
    };
  }

  function getSupabaseErrorType(status, parsedError) {
    if (parsedError && parsedError.code === "42501") {
      return "rls_or_permission_error";
    }

    if (status === 400) {
      return "table_filter_or_query_error";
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

  if (isBlank(matchColumn)) {
    return fail("plugin_input", "Informe a coluna de busca.", 400);
  }

  if (isBlank(matchValue)) {
    return fail("plugin_input", "Informe o valor de busca.", 400);
  }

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
      "API Key invalida. Use a anon key ou service_role key do Supabase.",
      401
    );
  }

  if (!isBlank(accessTokenInput) && !isJwt(accessTokenInput)) {
    return fail(
      "access_token_invalid",
      "Access Token informado nao e um JWT valido.",
      401
    );
  }

  const userBearerToken = firstJwt([
    accessTokenInput,
    currentUserAccessToken
  ]);
  const apiKeyRole = getJwtRole(apiKey);
  const bearerToken = userBearerToken || (apiKeyRole === "service_role" ? apiKey : "");

  if (!bearerToken) {
    return fail(
      "auth_token",
      "Access Token nao encontrado. Passe o access_token no input access_token ou use service_role no api_key_input.",
      401
    );
  }

  const params = new URLSearchParams();
  params.set(matchColumn, "eq." + matchValue);

  const url =
    "https://" +
    projectId +
    ".supabase.co/rest/v1/" +
    encodeURIComponent(tableName) +
    "?" +
    params.toString();

  let response;
  let responseText = "";

  try {
    response = await fetch(url, {
      method: "DELETE",
      headers: {
        "apikey": apiKey,
        "Authorization": "Bearer " + bearerToken,
        "Content-Type": "application/json",
        "Prefer": returnRow ? "return=representation" : "return=minimal"
      }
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
      "Erro Supabase " + response.status + " ao deletar de '" + tableName + "': " + errorMessage,
      response.status
    );
  }

  return {
    success: true,
    status: response.status,
    data: returnRow ? responseText : "",
    error: "",
    error_type: ""
  };
}
