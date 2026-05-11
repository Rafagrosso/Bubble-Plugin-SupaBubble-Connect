function(instance, properties, context) {
  var tableName = properties.table_name;
  var selectColumns = properties.select_columns || "*";
  var filterColumn = properties.filter_column;
  var filterValue = properties.filter_value;
  var orderColumn = properties.order_column;
  var ascending = properties.ascending === true;
  var limit = properties.limit;
  var showErrorPopup = properties.show_error_popup === true;

  function setError(message) {
    instance.publishState("success", false);
    instance.publishState("rows_json", "[]");
    instance.publishState("rows_json_list", []);
    instance.publishState("count", 0);
    instance.publishState("error_message", message);
    instance.publishState("is_loading", false);

    if (showErrorPopup) {
      alert(message);
    }
  }

  if (!tableName) {
    setError("Informe o nome da tabela.");
    return;
  }

  if (!window.APP || !window.APP.supabase) {
    setError("Supabase não foi inicializado.");
    return;
  }

  instance.publishState("is_loading", true);
  instance.publishState("error_message", "");

  var query = window.APP.supabase
    .from(tableName)
    .select(selectColumns);

  if (filterColumn && filterValue) {
    query = query.eq(filterColumn, filterValue);
  }

  if (orderColumn) {
    query = query.order(orderColumn, {
      ascending: ascending
    });
  }

  if (limit) {
    query = query.limit(limit);
  }

  query.then(function(result) {
    if (result.error) {
      setError("Erro ao consultar dados: " + result.error.message);
      return;
    }

    var rows = result.data || [];

    var rowsJsonList = rows.map(function(row) {
      return JSON.stringify(row);
    });

    instance.publishState("success", true);
    instance.publishState("rows_json", JSON.stringify(rows));
    instance.publishState("rows_json_list", rowsJsonList);
    instance.publishState("count", rows.length);
    instance.publishState("error_message", "");
    instance.publishState("is_loading", false);
  }).catch(function(error) {
    setError("Erro inesperado: " + error.message);
  });
}
