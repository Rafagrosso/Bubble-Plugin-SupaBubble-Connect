async function(properties, context) {
  const tableName = properties.table_name;

  const filter1Column = properties.filter_1_column;
  const filter1Operator = properties.filter_1_operator;
  const filter1Value = properties.filter_1_value;

  const filter2Column = properties.filter_2_column;
  const filter2Operator = properties.filter_2_operator;
  const filter2Value = properties.filter_2_value;

  const selectColumns = properties.select_columns || "*";
  const limit = properties.limit;
  const orderColumn = properties.order_column;
  const orderAscending = properties.order_ascending !== false;

  const apiKeyInput = properties.api_key_input;
  const accessTokenInput = properties.access_token;

  function isBlank(value) {
    return value === undefined || value === null || String(value).trim() === "";
  }

  function fail(errorType, message, status) {
    return {
      success: false,
      error: true,
      status: status || 0,
      message: message,
      data: [],
      count: 0,
      error_type: errorType
    };
  }

  function success(status, dataList, authMode) {
    return {
      success: true,
      error: false,
      status: status || 200,
      message: "Consulta realizada com sucesso.",
      data: dataList || [],
      count: dataList ? dataList.length : 0,
      error_type: "",
      auth_mode: authMode || ""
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

  function normalizeOperator(operatorText) {
    const value = String(operatorText || "").toLowerCase().trim();

    const operators = {
      "igual (eq)": "eq",
      "diferente (neq)": "neq",
      "maior que (gt)": "gt",
      "maior ou igual (gte)": "gte",
      "menor que (lt)": "lt",
      "menor ou igual (lte)": "lte",
      "contém (ilike)": "contains",
      "contem (ilike)": "contains",
      "começa com (ilike)": "starts",
      "comeca com (ilike)": "starts",
      "termina com (ilike)": "ends",
      "está em lista (in)": "in",
      "esta em lista (in)": "in",
      "é nulo (is null)": "is_null",
      "e nulo (is null)": "is_null",
      "não é nulo (not null)": "not_null",
      "nao e nulo (not null)": "not_null",

      "eq": "eq",
      "neq": "neq",
      "gt": "gt",
      "gte": "gte",
      "lt": "lt",
      "lte": "lte",
      "ilike": "contains",
      "in": "in",
      "is null": "is_null",
      "not null": "not_null"
    };

    return operators[value] || "";
  }

  function validateSelectColumns(value) {
    const text = String(value || "*").trim();

    if (text === "*") return true;

    return /^[a-zA-Z0-9_*,\s]+$/.test(text);
  }

  function validateAndAddFilter(params, column, operatorText, rawValue, filterLabel) {
    const hasColumn = !isBlank(column);

    if (!hasColumn) return null;

    const columnName = String(column).trim();

    if (!validateIdentifier(columnName)) {
      return fail(
        "filter_column_invalid",
        "Coluna inválida no " + filterLabel + ". Use apenas letras, números e underline.",
        400
      );
    }

    if (isBlank(operatorText)) {
      return fail("plugin_input", "Informe o operador do " + filterLabel + ".", 400);
    }

    const operator = normalizeOperator(operatorText);

    if (!operator) {
      return fail(
        "invalid_operator",
        "Operador inválido no " + filterLabel + ": " + operatorText,
        400
      );
    }

    if (operator !== "is_null" && operator !== "not_null" && isBlank(rawValue)) {
      return fail("plugin_input", "Informe o valor do " + filterLabel + ".", 400);
    }

    let filterValue = "";

    if (operator === "contains") {
      filterValue = "ilike.*" + String(rawValue) + "*";
    } else if (operator === "starts") {
      filterValue = "ilike." + String(rawValue) + "*";
    } else if (operator === "ends") {
      filterValue = "ilike.*" + String(rawValue);
    } else if (operator === "in") {
      const values = String(rawValue)
        .split(",")
        .map(function(item) {
          return item.trim();
        })
        .filter(function(item) {
          return item !== "";
        });

      if (!values.length) {
        return fail(
          "plugin_input",
          "Informe ao menos um valor para o operador 'Está em lista (in)'.",
          400
        );
      }

      filterValue = "in.(" + values.join(",") + ")";
    } else if (operator === "is_null") {
      filterValue = "is.null";
    } else if (operator === "not_null") {
      filterValue = "not.is.null";
    } else {
      filterValue = operator + "." + String(rawValue);
    }

    params.set(columnName, filterValue);

    return null;
  }

  function getSupabaseErrorType(status, parsedError) {
    if (parsedError && parsedError.code === "42501") return "rls_or_permission_error";
    if (status === 400) return "table_filter_or_query_error";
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

  if (!validateSelectColumns(selectColumns)) {
    return fail(
      "select_columns_invalid",
      "Select columns inválido. Use '*', ou colunas separadas por vírgula.",
      400
    );
  }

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

  params.set("select", String(selectColumns).trim());

  let filterError = validateAndAddFilter(
    params,
    filter1Column,
    filter1Operator,
    filter1Value,
    "filtro 1"
  );

  if (filterError) return filterError;

  filterError = validateAndAddFilter(
    params,
    filter2Column,
    filter2Operator,
    filter2Value,
    "filtro 2"
  );

  if (filterError) return filterError;

  if (!isBlank(limit)) {
    const parsedLimit = Number(limit);

    if (isNaN(parsedLimit) || parsedLimit < 0) {
      return fail("plugin_input", "Limit precisa ser um número válido maior ou igual a zero.", 400);
    }

    params.set("limit", String(parsedLimit));
  }

  if (!isBlank(orderColumn)) {
    if (!validateIdentifier(orderColumn)) {
      return fail(
        "order_column_invalid",
        "Coluna de ordenação inválida. Use apenas letras, números e underline.",
        400
      );
    }

    params.set(
      "order",
      String(orderColumn).trim() + "." + (orderAscending ? "asc" : "desc")
    );
  }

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
      method: "GET",
      headers: {
        "apikey": apiKey,
        "Authorization": "Bearer " + bearerToken,
        "Content-Type": "application/json",
        "Prefer": "count=exact"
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
      "Erro Supabase " + response.status + " ao consultar '" + tableName + "': " + errorMessage,
      response.status
    );
  }

  let parsed;
  let dataList;

  try {
    parsed = responseText ? JSON.parse(responseText) : [];

    if (!Array.isArray(parsed)) {
      parsed = [parsed];
    }

    dataList = parsed.map(function(row) {
      return JSON.stringify(row);
    });
  } catch (error) {
    return fail(
      "response_parse_error",
      "A resposta do Supabase não pôde ser lida como JSON: " + (error.message || String(error)),
      response.status
    );
  }

  return success(response.status, dataList, authMode);
}