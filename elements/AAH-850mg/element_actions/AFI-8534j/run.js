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
  var matchOperator = String(properties.match_operator || "igual a").trim().toLowerCase();

  if (!tableName) return reportError("Informe o nome da tabela.");
  if (!matchColumn) return reportError("Informe a coluna de busca.");

  if (matchValue === undefined || matchValue === null || String(matchValue) === "") {
    return reportError("Informe o valor de busca.");
  }

  var filter;

  if (matchOperator === "igual a") {
    filter = "eq." + String(matchValue);
  } else if (matchOperator === "contenha") {
    filter = "ilike.*" + String(matchValue) + "*";
  } else if (matchOperator === "diferente de") {
    filter = "neq." + String(matchValue);
  } else {
    return reportError("Operador inválido recebido: " + properties.match_operator);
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
      params.set(String(matchColumn), filter);

      var url =
        "https://" +
        projectId +
        ".supabase.co/rest/v1/" +
        encodeURIComponent(tableName) +
        "?" +
        params.toString();

      return fetch(url, {
        method: "DELETE",
        headers: {
          "apikey": anonKey,
          "Authorization": "Bearer " + (accessToken || anonKey),
          "Prefer": "return=minimal"
        }
      });
    })
    .then(function(response) {
      return response.text().then(function(responseText) {
        if (!response.ok) {
          return reportError(
            "Erro ao deletar dados: " + response.status + " - " + responseText
          );
        }
      });
    })
    .catch(function(error) {
      return reportError(
        "Erro inesperado ao deletar dados: " +
        (error && error.message ? error.message : String(error))
      );
    });
}
