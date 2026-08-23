function(instance, properties, context) {
  window.SUPABUBBLE_CONNECT = window.SUPABUBBLE_CONNECT || {};
  window.APP = window.APP || {};

  var showErrorPopup = properties.show_error_popup === true;

  function reportError(message) {
    console.error("[SupaBubble Connect] " + message);

    try {
      instance.publishState("error_message", message);
    } catch(e) {}

    if (showErrorPopup) alert(message);
  }

  var tableName = properties.table_name;
  var matchColumn = properties.match_column;
  var matchValue = properties.match_value;
  var dataJson = properties.data_json;

  if (!tableName) return reportError("Informe o nome da tabela.");
  if (!matchColumn) return reportError("Informe a coluna de busca.");

  if (matchValue === undefined || matchValue === null || String(matchValue) === "") {
    return reportError("Informe o valor de busca.");
  }

  if (!dataJson) return reportError("Informe os dados em JSON.");

  var rowData;

  try {
    rowData = JSON.parse(dataJson);
  } catch (error) {
    return reportError("JSON inválido: " + error.message);
  }

  if (!rowData || typeof rowData !== "object" || Array.isArray(rowData)) {
    return reportError("O JSON precisa ser um objeto. Exemplo: {\"nome\":\"João\"}");
  }

  var projectId = context.keys["Project ID"] || context.keys.project_id;
  var anonKey = context.keys["Anon Public Key"] || context.keys.anon_public_key;

  if (!projectId) return reportError("Project ID não configurado nas keys do plugin.");
  if (!anonKey) return reportError("Anon Public Key não configurada nas keys do plugin.");

  var supabase =
    window.SUPABUBBLE_CONNECT.supabase ||
    window.APP.supabase;

  function getAccessToken() {
    if (!supabase || !supabase.auth) return Promise.resolve("");

    return supabase.auth.getSession().then(function(sessionResult) {
      var session = sessionResult && sessionResult.data
        ? sessionResult.data.session
        : null;

      return session && session.access_token ? session.access_token : "";
    }).catch(function() {
      return "";
    });
  }

  try {
    instance.publishState("error_message", "");
  } catch(e) {}

  return getAccessToken()
    .then(function(accessToken) {
      var params = new URLSearchParams();
      params.set(String(matchColumn), "eq." + String(matchValue));

      var url =
        "https://" +
        projectId +
        ".supabase.co/rest/v1/" +
        encodeURIComponent(tableName) +
        "?" +
        params.toString();

      return fetch(url, {
        method: "PATCH",
        headers: {
          "apikey": anonKey,
          "Authorization": "Bearer " + (accessToken || anonKey),
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify(rowData)
      });
    })
    .then(function(response) {
      return response.text().then(function(responseText) {
        if (!response.ok) {
          return reportError(
            "Erro ao atualizar dados: " + response.status + " - " + responseText
          );
        }
      });
    })
    .catch(function(error) {
      return reportError(
        "Erro inesperado ao atualizar dados: " +
        (error && error.message ? error.message : String(error))
      );
    });
}
