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

  const projectIdInput = properties.project_id_input;
  const apiKeyInput = properties.api_key_input;
  const accessTokenInput = properties.access_token;

  function fail(errorType, message, status) {
    console.error(errorType + ": " + message);

    return {
      success: false,
      status: status || 0,
      data: "",
      count: 0,
      error: message,
      error_type: errorType
    };
  }

  function normalizeOperator(operatorText) {
    const value = (operatorText || "").toLowerCase().trim();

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
      "nao e nulo (not null)": "not_null"
    };

    return operators[value] || "";
  }

  function validateAndAddFilter(params, column, operatorText, rawValue, filterLabel) {
    const hasColumn =
      column !== undefined &&
      column !== null &&
      String(column).trim() !== "";

    if (!hasColumn) {
      return null;
    }

    const hasOperator =
      operatorText !== undefined &&
      operatorText !== null &&
      String(operatorText).trim() !== "";

    const hasValue =
      rawValue !== undefined &&
      rawValue !== null &&
      String(rawValue).trim() !== "";

    const columnName = String(column).trim();

    if (!hasOperator) {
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

    if (
      operator !== "is_null" &&
      operator !== "not_null" &&
      !hasValue
    ) {
      return fail("plugin_input", "Informe o valor do " + filterLabel + ".", 400);
    }

    let filterValue;

    if (operator === "contains") {
      filterValue = "ilike.*" + rawValue + "*";
    } else if (operator === "starts") {
      filterValue = "ilike." + rawValue + "*";
    } else if (operator === "ends") {
      filterValue = "ilike.*" + rawValue;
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
      filterValue = operator + "." + rawValue;
    }

    params.set(columnName, filterValue);
    return null;
  }

  if (!tableName) {
    return fail("plugin_input", "Informe o nome da tabela.", 400);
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

  params.set("select", selectColumns);

  let filterError;

  filterError = validateAndAddFilter(
    params,
    filter1Column,
    filter1Operator,
    filter1Value,
    "filtro 1"
  );

  if (filterError) {
    return filterError;
  }

  filterError = validateAndAddFilter(
    params,
    filter2Column,
    filter2Operator,
    filter2Value,
    "filtro 2"
  );

  if (filterError) {
    return filterError;
  }

  if (limit !== undefined && limit !== null && limit !== "") {
    const parsedLimit = Number(limit);

    if (isNaN(parsedLimit) || parsedLimit < 0) {
      return fail("plugin_input", "Limit precisa ser um número válido.", 400);
    }

    params.set("limit", String(parsedLimit));
  }

  if (orderColumn) {
    params.set(
      "order",
      orderColumn + "." + (orderAscending ? "asc" : "desc")
    );
  }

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
      method: "GET",
      headers: {
        "apikey": apiKey,
        "Authorization": "Bearer " + bearerToken,
        "Accept": "application/json"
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

  let count = 0;

  try {
    const parsed = responseText ? JSON.parse(responseText) : [];
    count = Array.isArray(parsed) ? parsed.length : 0;
  } catch (error) {
    return fail(
      "response_parse_error",
      "A resposta do Supabase não pôde ser lida como JSON: " + error.message,
      response.status
    );
  }

  return {
    success: true,
    status: response.status,
    data: responseText,
    count: count,
    error: "",
    error_type: ""
  };
}