async function(properties, context) {
  const tableName = properties.table_name;
  const matchColumn = properties.match_column;
  const matchValue = properties.match_value;

  const projectIdInput = properties.project_id_input;
  const apiKeyInput = properties.api_key_input;
  const accessTokenInput = properties.access_token;

  const returnRow = properties.return_row === true;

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

  if (!tableName) {
    return fail("plugin_input", "Informe o nome da tabela.", 400);
  }

  if (!matchColumn) {
    return fail("plugin_input", "Informe a coluna de busca.", 400);
  }

  if (
    matchValue === undefined ||
    matchValue === null ||
    matchValue === ""
  ) {
    return fail("plugin_input", "Informe o valor de busca.", 400);
  }

  const pluginProjectId =
    context.keys["Project ID"] ||
    context.keys.project_id;

  const pluginAnonKey =
    context.keys["Anon Public Key"] ||
    context.keys.anon_public_key;

  const projectId = projectIdInput || pluginProjectId;
  const apiKey = apiKeyInput || pluginAnonKey;

  if (!projectId) {
    return fail(
      "plugin_key",
      "Project ID não informado e não configurado nas keys do plugin.",
      400
    );
  }

  if (!apiKey) {
    return fail(
      "plugin_key",
      "API Key não informada e Anon Public Key não configurada no plugin.",
      400
    );
  }

  const bearerToken = accessTokenInput || apiKey;

  const params = new URLSearchParams();
  params.set(matchColumn, "eq." + matchValue);

  const url =
    "https://" +
    projectId +
    ".supabase.co/rest/v1/" +
    encodeURIComponent(tableName) +
    "?" +
    params.toString();

  // Evita que um workflow do Bubble fique pendurado se o Supabase não responder.
  function requestOptions(options) {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      options.signal = AbortSignal.timeout(20000);
    }
    return options;
  }

  let response;
  let responseText = "";

  try {
    response = await fetch(url, requestOptions({
      method: "DELETE",
      headers: {
        "apikey": apiKey,
        "Authorization": "Bearer " + bearerToken,
        "Prefer": returnRow ? "return=representation" : "return=minimal"
      }
    }));

    responseText = await response.text();
  } catch (error) {
    return fail(
      "network_or_fetch",
      "Erro ao conectar com o Supabase: " + error.message,
      0
    );
  }

  if (!response.ok) {
    let errorType = "supabase_error";
    let errorMessage = responseText;

    try {
      const parsedError = JSON.parse(responseText);

      if (parsedError.code) {
        errorType = "supabase_" + parsedError.code;
      }

      errorMessage =
        parsedError.message ||
        parsedError.details ||
        parsedError.hint ||
        responseText;
    } catch (error) {
      errorMessage = responseText || "Erro desconhecido retornado pelo Supabase.";
    }

    if (response.status === 400) {
      errorType = "table_filter_or_query_error";
    }

    if (response.status === 401) {
      errorType = "auth_error";
    }

    if (response.status === 403) {
      errorType = "rls_or_permission_error";
    }

    if (response.status === 404) {
      errorType = "table_not_found";
    }

    return fail(
      errorType,
      "Erro Supabase: " + response.status + " - " + errorMessage,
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