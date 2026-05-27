function(properties, context) {

  var tableName = properties.table_name;
  var matchColumn = properties.match_column;
  var matchValue = properties.match_value;
  var matchOperator = String(properties.match_operator || "igual a").trim().toLowerCase();
  var showErrorPopup = properties.show_error_popup === true;

  function throwError(message) {
    if (showErrorPopup) {
      throw new Error(message);
    }
    return;
  }

  if (!tableName) return throwError("Informe o nome da tabela.");
  if (!matchColumn) return throwError("Informe a coluna de busca.");
  if (!matchValue) return throwError("Informe o valor de busca.");

  var projectId = context.keys["Project ID"] || context.keys.project_id;
  var anonKey = context.keys["Anon Public Key"] || context.keys.anon_public_key;

  if (!projectId) return throwError("Project ID não configurado.");
  if (!anonKey) return throwError("Anon Public Key não configurada.");

  if (!window.APP || !window.APP.supabase) {
    return throwError("Supabase client não encontrado em window.APP.supabase.");
  }

  return window.APP.supabase.auth.getSession()
    .then(function(sessionResult) {

      var session = sessionResult && sessionResult.data
        ? sessionResult.data.session
        : null;

      var accessToken = session ? session.access_token : "";

      if (!accessToken) {
        return throwError("Usuário não está logado no Supabase.");
      }

      var filter = "";

      if (matchOperator === "igual a") {
        filter = "eq." + encodeURIComponent(matchValue);
      } else if (matchOperator === "contenha") {
        filter = "ilike.*" + encodeURIComponent(matchValue) + "*";
      } else if (matchOperator === "diferente de") {
        filter = "neq." + encodeURIComponent(matchValue);
      } else {
        return throwError("Operador inválido recebido: " + properties.match_operator);
      }

      var url =
        "https://" +
        projectId +
        ".supabase.co/rest/v1/" +
        encodeURIComponent(tableName) +
        "?" +
        encodeURIComponent(matchColumn) +
        "=" +
        filter;

      return fetch(url, {
        method: "DELETE",
        headers: {
          "apikey": anonKey,
          "Authorization": "Bearer " + accessToken,
          "Content-Type": "application/json"
        }
      });

    })
    .then(function(response) {

      if (!response) return;

      return response.text().then(function(responseText) {

        if (!response.ok) {
          return throwError("Erro Supabase: " + response.status + " - " + responseText);
        }

        console.log("Delete executado com sucesso.");

      });

    })
    .catch(function(error) {
      return throwError(error.message);
    });

}