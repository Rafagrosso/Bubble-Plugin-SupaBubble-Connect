async function(properties, context) {
  const tableName = properties.table_name;
  const dataJson = properties.data_json;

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

  if (!dataJson) {
    return fail("plugin_input", "Informe os dados em JSON.", 400);
  }

  let rowData;

  try {
    rowData = JSON.parse(dataJson);
  } catch (error) {
    return fail("json_syntax", "JSON inválido: " + error.message, 400);
  }

  if (!rowData || typeof rowData !== "object") {
    return fail(
      "json_format",
      "O JSON precisa ser um objeto ou uma lista de objetos. Exemplo: {\"nome\":\"João\"}",
      400
    );
  }

  if (Array.isArray(rowData)) {
    if (rowData.length === 0) {
      return fail("json_format", "A lista de registros está vazia.", 400);
    }

    const invalidRow = rowData.some(function(row) {
      return !row || typeof row !== "object" || Array.isArray(row);
    });

    if (invalidRow) {
      return fail(
        "json_format",
        "Cada item da lista precisa ser um objeto. Exemplo: [{\"nome\":\"João\"}]",
        400
      );
    }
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

  /*
    Regras:
    - api_key_input preenchido: usa essa key no header apikey.
      Pode ser anon key ou service role key.
    - api_key_input vazio: usa Anon Public Key configurada no plugin.
    - access_token preenchido: usa ele no Authorization Bearer.
    - access_token vazio: usa a própria apiKey no Authorization Bearer.

    Para RLS com usuário logado:
      apiKey = anon key
      accessTokenInput = access token JWT do usuário

    Para server-side sem usuário/RLS:
      apiKey = service role key
      accessTokenInput pode ficar vazio
  */

  const bearerToken = accessTokenInput || apiKey;

  const url =
    "https://" +
    projectId +
    ".supabase.co/rest/v1/" +
    encodeURIComponent(tableName);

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
      method: "POST",
      headers: {
        "apikey": apiKey,
        "Authorization": "Bearer " + bearerToken,
        "Content-Type": "application/json",
        "Prefer": returnRow ? "return=representation" : "return=minimal"
      },
      body: JSON.stringify(rowData)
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
      errorType = "table_or_payload_error";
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